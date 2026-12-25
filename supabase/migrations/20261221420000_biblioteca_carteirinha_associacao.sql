begin;

create sequence public.biblioteca_associacao_cartao_seq;
alter table public.biblioteca_associacoes add column codigo_cartao text;

update public.biblioteca_associacoes
set codigo_cartao = 'GEEF-BIB-' || lpad(nextval('public.biblioteca_associacao_cartao_seq')::text, 8, '0')
where codigo_cartao is null;

alter table public.biblioteca_associacoes
  alter column codigo_cartao set not null,
  add constraint biblioteca_associacoes_codigo_cartao_format_check
    check (codigo_cartao ~ '^GEEF-BIB-[0-9]{8,}$');
create unique index biblioteca_associacoes_codigo_cartao_uidx
  on public.biblioteca_associacoes (codigo_cartao);
alter sequence public.biblioteca_associacao_cartao_seq
  owned by public.biblioteca_associacoes.codigo_cartao;

create or replace function public.biblioteca_proteger_codigo_cartao()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  if tg_op = 'INSERT' then
    if new.codigo_cartao is null then
      new.codigo_cartao := 'GEEF-BIB-' || lpad(nextval('public.biblioteca_associacao_cartao_seq')::text, 8, '0');
    end if;
  elsif new.codigo_cartao is distinct from old.codigo_cartao then
    raise check_violation using message = 'O código da carteirinha é permanente.';
  end if;
  return new;
end;
$$;

create trigger biblioteca_associacoes_codigo_cartao
before insert or update of codigo_cartao on public.biblioteca_associacoes
for each row execute function public.biblioteca_proteger_codigo_cartao();
revoke all on function public.biblioteca_proteger_codigo_cartao() from public, anon, authenticated;
revoke all on sequence public.biblioteca_associacao_cartao_seq from public, anon, authenticated;

drop function public.biblioteca_listar_associacoes_v2(text);
create function public.biblioteca_listar_associacoes_v2(p_busca text default null)
returns table (
  id uuid, pessoa_id uuid, nome text, status text, inicio_em date,
  fim_em date, observacoes text, criado_em timestamptz,
  tipo_associacao_id uuid, tipo_associacao_nome text, codigo_cartao text
)
language plpgsql stable security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if not public.can_access_library_module('biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  return query
    select associacao.id, associacao.pessoa_id, pessoa.nome, associacao.status,
      associacao.inicio_em, associacao.fim_em, associacao.observacoes, associacao.criado_em,
      associacao.tipo_associacao_id, tipo.nome, associacao.codigo_cartao
    from public.biblioteca_associacoes associacao
    join public.pessoas pessoa on pessoa.id = associacao.pessoa_id
    left join public.biblioteca_tipos_associacao tipo on tipo.id = associacao.tipo_associacao_id
    where nullif(trim(p_busca), '') is null
      or pessoa.nome ilike '%' || trim(p_busca) || '%'
      or associacao.codigo_cartao ilike '%' || trim(p_busca) || '%'
    order by (associacao.status = 'ativo') desc, pessoa.nome, associacao.inicio_em desc;
end;
$$;
revoke all on function public.biblioteca_listar_associacoes_v2(text) from public, anon;
grant execute on function public.biblioteca_listar_associacoes_v2(text) to authenticated;

commit;
