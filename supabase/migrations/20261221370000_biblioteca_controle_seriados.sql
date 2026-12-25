begin;

create table public.biblioteca_assinaturas_seriados (
  id uuid primary key default gen_random_uuid(),
  livro_id uuid not null references public.catalogo_livros(id) on delete restrict,
  fornecedor text,
  inicio_em date not null,
  fim_em date,
  periodicidade text not null check (periodicidade in ('semanal','quinzenal','mensal','bimestral','trimestral','semestral','anual')),
  intervalo smallint not null default 1 check (intervalo between 1 and 24),
  proximo_fasciculo_em date not null,
  ativo boolean not null default true,
  observacao text,
  criado_por uuid not null references auth.users(id) on delete restrict,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  check (fim_em is null or fim_em >= inicio_em)
);

create table public.biblioteca_fasciculos_seriados (
  id uuid primary key default gen_random_uuid(),
  assinatura_id uuid not null references public.biblioteca_assinaturas_seriados(id) on delete restrict,
  previsto_para date not null,
  volume text,
  numero text,
  situacao text not null default 'previsto' check (situacao in ('previsto','recebido','cancelado')),
  recebido_em timestamptz,
  recebido_por uuid references auth.users(id) on delete restrict,
  exemplar_id uuid references public.exemplares(id) on delete restrict,
  observacao text,
  criado_em timestamptz not null default now(),
  unique (assinatura_id, previsto_para),
  check ((situacao = 'recebido') = (recebido_em is not null)),
  check ((situacao = 'recebido') = (recebido_por is not null))
);

create index biblioteca_assinaturas_seriados_ativas_idx on public.biblioteca_assinaturas_seriados (proximo_fasciculo_em) where ativo;
create index biblioteca_assinaturas_seriados_livro_idx on public.biblioteca_assinaturas_seriados (livro_id);
create index biblioteca_assinaturas_seriados_criador_idx on public.biblioteca_assinaturas_seriados (criado_por);
create index biblioteca_fasciculos_seriados_status_idx on public.biblioteca_fasciculos_seriados (situacao, previsto_para desc);
create index biblioteca_fasciculos_seriados_assinatura_idx on public.biblioteca_fasciculos_seriados (assinatura_id, previsto_para desc);
create index biblioteca_fasciculos_seriados_recebido_por_idx on public.biblioteca_fasciculos_seriados (recebido_por) where recebido_por is not null;
create index biblioteca_fasciculos_seriados_exemplar_idx on public.biblioteca_fasciculos_seriados (exemplar_id) where exemplar_id is not null;

alter table public.biblioteca_assinaturas_seriados enable row level security;
alter table public.biblioteca_fasciculos_seriados enable row level security;
revoke all on public.biblioteca_assinaturas_seriados, public.biblioteca_fasciculos_seriados from anon, authenticated;
grant select on public.biblioteca_assinaturas_seriados, public.biblioteca_fasciculos_seriados to authenticated;
create policy biblioteca_assinaturas_seriados_staff_select on public.biblioteca_assinaturas_seriados
  for select to authenticated using (public.has_system_permission('pode_biblioteca'));
create policy biblioteca_fasciculos_seriados_staff_select on public.biblioteca_fasciculos_seriados
  for select to authenticated using (public.has_system_permission('pode_biblioteca'));

create or replace function public.biblioteca_seriado_proxima_data(p_data date, p_periodicidade text, p_intervalo smallint)
returns date language sql immutable strict
set search_path = pg_catalog
as $$
  select case
    when p_periodicidade = 'semanal' then p_data + (7 * p_intervalo)
    when p_periodicidade = 'quinzenal' then p_data + (14 * p_intervalo)
    else
      case when p_data = (date_trunc('month', p_data::timestamp) + interval '1 month - 1 day')::date
        then (date_trunc('month', p_data::timestamp) + make_interval(months =>
          case p_periodicidade when 'mensal' then p_intervalo when 'bimestral' then 2 * p_intervalo
            when 'trimestral' then 3 * p_intervalo when 'semestral' then 6 * p_intervalo else 12 * p_intervalo end
        ) + interval '1 month - 1 day')::date
        else least(
          (date_trunc('month', p_data::timestamp) + make_interval(months =>
            case p_periodicidade when 'mensal' then p_intervalo when 'bimestral' then 2 * p_intervalo
              when 'trimestral' then 3 * p_intervalo when 'semestral' then 6 * p_intervalo else 12 * p_intervalo end
          ) + (extract(day from p_data)::integer - 1) * interval '1 day')::date,
          (date_trunc('month', p_data::timestamp) + make_interval(months =>
            case p_periodicidade when 'mensal' then p_intervalo when 'bimestral' then 2 * p_intervalo
              when 'trimestral' then 3 * p_intervalo when 'semestral' then 6 * p_intervalo else 12 * p_intervalo end
          ) + interval '1 month - 1 day')::date
        )
      end
  end;
$$;
revoke all on function public.biblioteca_seriado_proxima_data(date, text, smallint) from public, anon, authenticated;

create or replace function public.biblioteca_seriado_gerar_previsoes(p_assinatura_id uuid, p_ate date default null)
returns integer language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare v_assinatura public.biblioteca_assinaturas_seriados%rowtype; v_data date; v_ate date; v_count integer := 0;
begin
  if auth.uid() is null or not public.has_system_permission('pode_biblioteca') then raise exception 'Acesso negado' using errcode = '42501'; end if;
  select * into v_assinatura from public.biblioteca_assinaturas_seriados where id = p_assinatura_id for update;
  if not found then raise exception 'Assinatura não encontrada' using errcode = '22023'; end if;
  v_data := v_assinatura.proximo_fasciculo_em;
  v_ate := least(coalesce(p_ate, current_date + 365), coalesce(v_assinatura.fim_em, current_date + 365));
  if v_ate < v_data then return 0; end if;
  while v_data <= v_ate and v_count < 120 loop
    insert into public.biblioteca_fasciculos_seriados (assinatura_id, previsto_para)
    values (p_assinatura_id, v_data) on conflict (assinatura_id, previsto_para) do nothing;
    if found then v_count := v_count + 1; end if;
    v_data := public.biblioteca_seriado_proxima_data(v_data, v_assinatura.periodicidade, v_assinatura.intervalo);
  end loop;
  update public.biblioteca_assinaturas_seriados set proximo_fasciculo_em = v_data, atualizado_em = now() where id = p_assinatura_id;
  return v_count;
end;
$$;

create or replace function public.biblioteca_seriado_criar_assinatura(
  p_livro_id uuid, p_inicio_em date, p_periodicidade text, p_fornecedor text default null,
  p_intervalo smallint default 1, p_fim_em date default null, p_observacao text default null
)
returns uuid language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare v_id uuid;
begin
  if auth.uid() is null or not public.has_system_permission('pode_biblioteca') then raise exception 'Acesso negado' using errcode = '42501'; end if;
  if p_inicio_em is null or (p_fim_em is not null and p_fim_em < p_inicio_em) or p_intervalo not between 1 and 24
    or p_periodicidade not in ('semanal','quinzenal','mensal','bimestral','trimestral','semestral','anual') then
    raise exception 'Dados da assinatura inválidos' using errcode = '22023';
  end if;
  if not exists (select 1 from public.catalogo_livros where id = p_livro_id and ativo) then raise exception 'Título seriado indisponível' using errcode = '22023'; end if;
  insert into public.biblioteca_assinaturas_seriados (livro_id, fornecedor, inicio_em, fim_em, periodicidade, intervalo, proximo_fasciculo_em, observacao, criado_por)
  values (p_livro_id, nullif(btrim(p_fornecedor), ''), p_inicio_em, p_fim_em, p_periodicidade, p_intervalo, p_inicio_em, nullif(btrim(p_observacao), ''), auth.uid())
  returning id into v_id;
  perform public.biblioteca_seriado_gerar_previsoes(v_id, least(coalesce(p_fim_em, current_date + 365), current_date + 365));
  return v_id;
end;
$$;

create or replace function public.biblioteca_seriado_receber_fasciculo(p_fasciculo_id uuid, p_codigo text, p_localizacao text default null, p_volume text default null, p_numero text default null, p_observacao text default null)
returns uuid language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare v_fasciculo public.biblioteca_fasciculos_seriados%rowtype; v_assinatura public.biblioteca_assinaturas_seriados%rowtype; v_obra_id uuid; v_exemplar_id uuid; v_localizacao_id uuid; v_codigo text := btrim(coalesce(p_codigo, ''));
begin
  if auth.uid() is null or not public.has_system_permission('pode_biblioteca') then raise exception 'Acesso negado' using errcode = '42501'; end if;
  if v_codigo = '' or length(v_codigo) > 120 then raise exception 'Código do exemplar inválido' using errcode = '22023'; end if;
  select * into v_fasciculo from public.biblioteca_fasciculos_seriados where id = p_fasciculo_id for update;
  if not found or v_fasciculo.situacao <> 'previsto' then raise exception 'Fascículo não está pendente de recebimento' using errcode = '22023'; end if;
  select * into v_assinatura from public.biblioteca_assinaturas_seriados where id = v_fasciculo.assinatura_id;
  select id into v_obra_id from public.obras where livro_id = v_assinatura.livro_id order by criado_em, id limit 1;
  if v_obra_id is null then
    insert into public.obras (livro_id, titulo, autor, editora, isbn, categoria, sinopse, capa_url, publico, ativo)
    select id, titulo, autor, editora, isbn, categoria, sinopse, capa_url, publico, true from public.catalogo_livros where id = v_assinatura.livro_id returning id into v_obra_id;
  end if;
  if nullif(btrim(p_localizacao), '') is not null then
    insert into public.biblioteca_localizacoes (nome) values (btrim(p_localizacao)) on conflict (nome_normalizado) do nothing;
    select id into v_localizacao_id from public.biblioteca_localizacoes where nome_normalizado = lower(btrim(p_localizacao));
  end if;
  insert into public.exemplares (obra_id, codigo, localizacao, localizacao_id, origem, situacao)
  values (v_obra_id, v_codigo, nullif(btrim(p_localizacao), ''), v_localizacao_id, 'assinatura de periódico', 'disponivel') returning id into v_exemplar_id;
  update public.biblioteca_fasciculos_seriados set situacao = 'recebido', recebido_em = now(), recebido_por = auth.uid(), exemplar_id = v_exemplar_id,
    volume = coalesce(nullif(btrim(p_volume), ''), volume), numero = coalesce(nullif(btrim(p_numero), ''), numero), observacao = coalesce(nullif(btrim(p_observacao), ''), observacao)
  where id = p_fasciculo_id;
  return v_exemplar_id;
end;
$$;

revoke all on function public.biblioteca_seriado_gerar_previsoes(uuid, date) from public, anon;
revoke all on function public.biblioteca_seriado_criar_assinatura(uuid, date, text, text, smallint, date, text) from public, anon;
revoke all on function public.biblioteca_seriado_receber_fasciculo(uuid, text, text, text, text, text) from public, anon;
grant execute on function public.biblioteca_seriado_gerar_previsoes(uuid, date) to authenticated;
grant execute on function public.biblioteca_seriado_criar_assinatura(uuid, date, text, text, smallint, date, text) to authenticated;
grant execute on function public.biblioteca_seriado_receber_fasciculo(uuid, text, text, text, text, text) to authenticated;

commit;
