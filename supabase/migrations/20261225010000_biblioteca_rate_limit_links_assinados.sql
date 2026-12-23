begin;

create table public.biblioteca_limite_urls_assinadas (
  chave_cliente_hash text primary key
    check (chave_cliente_hash ~ '^[0-9a-f]{64}$'),
  janela_iniciada_em timestamptz not null,
  quantidade smallint not null check (quantidade between 1 and 21),
  atualizado_em timestamptz not null
);

create index biblioteca_limite_urls_assinadas_expiracao_idx
  on public.biblioteca_limite_urls_assinadas (atualizado_em);

alter table public.biblioteca_limite_urls_assinadas enable row level security;
revoke all on public.biblioteca_limite_urls_assinadas from public, anon, authenticated;

create or replace function public.biblioteca_tomar_cota_url_assinada(p_chave_cliente_hash text)
returns table (permitido boolean, retry_after_segundos integer)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_agora timestamptz := clock_timestamp();
  v_linha public.biblioteca_limite_urls_assinadas%rowtype;
begin
  if p_chave_cliente_hash is null or p_chave_cliente_hash !~ '^[0-9a-f]{64}$' then
    raise invalid_parameter_value using message = 'A chave anônima do cliente é inválida.';
  end if;

  delete from public.biblioteca_limite_urls_assinadas
  where atualizado_em < v_agora - interval '24 hours';

  insert into public.biblioteca_limite_urls_assinadas (
    chave_cliente_hash, janela_iniciada_em, quantidade, atualizado_em
  ) values (p_chave_cliente_hash, v_agora, 1, v_agora)
  on conflict (chave_cliente_hash) do update set
    janela_iniciada_em = case
      when biblioteca_limite_urls_assinadas.janela_iniciada_em + interval '1 minute' <= v_agora
        then v_agora
      else biblioteca_limite_urls_assinadas.janela_iniciada_em
    end,
    quantidade = case
      when biblioteca_limite_urls_assinadas.janela_iniciada_em + interval '1 minute' <= v_agora
        then 1
      else least(biblioteca_limite_urls_assinadas.quantidade + 1, 21)
    end,
    atualizado_em = v_agora
  returning * into v_linha;

  return query select
    v_linha.quantidade <= 20,
    case when v_linha.quantidade <= 20 then 0
      else greatest(1, ceil(extract(epoch from (v_linha.janela_iniciada_em + interval '1 minute' - v_agora)))::integer)
    end;
end;
$$;

revoke all on function public.biblioteca_tomar_cota_url_assinada(text) from public, anon, authenticated;
grant execute on function public.biblioteca_tomar_cota_url_assinada(text) to service_role;

comment on table public.biblioteca_limite_urls_assinadas is
  'Janela distribuída de emissões de URL assinada; guarda somente SHA-256 do identificador anônimo do cliente.';
comment on function public.biblioteca_tomar_cota_url_assinada(text) is
  'Aplica atomicamente o limite de 20 URLs assinadas por chave anônima em janela de um minuto, compartilhada entre réplicas.';

commit;
