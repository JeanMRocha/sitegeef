begin;

create table if not exists public.biblioteca_emprestimo_reconciliacoes (
  id uuid primary key default gen_random_uuid(),
  emprestimo_id uuid not null references public.emprestimos(id) on delete restrict,
  categoria text not null check (categoria in (
    'dados_historicos','data_retirada','prazo_devolucao','devolucao','exemplar','pessoa','multa_financeiro','outro'
  )),
  resumo text not null check (length(btrim(resumo)) between 10 and 200),
  detalhes text not null check (length(btrim(detalhes)) between 10 and 2000),
  estado text not null default 'aberta' check (estado in ('aberta','resolvida')),
  criado_por uuid not null references auth.users(id) on delete restrict,
  criado_em timestamptz not null default now(),
  resolvido_por uuid references auth.users(id) on delete restrict,
  resolvido_em timestamptz,
  resolucao text check (resolucao is null or length(btrim(resolucao)) between 10 and 2000),
  constraint biblioteca_emprestimo_reconciliacao_resolution_check check (
    (estado = 'aberta' and resolvido_por is null and resolvido_em is null and resolucao is null)
    or (estado = 'resolvida' and resolvido_por is not null and resolvido_em is not null and resolucao is not null)
  )
);

create index if not exists biblioteca_emprestimo_reconciliacoes_loan_idx
  on public.biblioteca_emprestimo_reconciliacoes (emprestimo_id, criado_em desc, id desc);
create index if not exists biblioteca_emprestimo_reconciliacoes_open_idx
  on public.biblioteca_emprestimo_reconciliacoes (criado_em desc, id desc)
  where estado = 'aberta';

create table if not exists public.biblioteca_emprestimo_reconciliacao_eventos (
  id uuid primary key default gen_random_uuid(),
  reconciliacao_id uuid not null references public.biblioteca_emprestimo_reconciliacoes(id) on delete restrict,
  tipo text not null check (tipo in ('aberta','resolvida')),
  dados jsonb not null,
  ator_id uuid not null references auth.users(id) on delete restrict,
  ocorrido_em timestamptz not null default now()
);

create index if not exists biblioteca_emprestimo_reconciliacao_eventos_timeline_idx
  on public.biblioteca_emprestimo_reconciliacao_eventos (reconciliacao_id, ocorrido_em, id);

alter table public.biblioteca_emprestimo_reconciliacoes enable row level security;
alter table public.biblioteca_emprestimo_reconciliacao_eventos enable row level security;
revoke all on public.biblioteca_emprestimo_reconciliacoes from public, anon, authenticated;
revoke all on public.biblioteca_emprestimo_reconciliacao_eventos from public, anon, authenticated;
grant select on public.biblioteca_emprestimo_reconciliacoes to authenticated;
grant select on public.biblioteca_emprestimo_reconciliacao_eventos to authenticated;
grant all on public.biblioteca_emprestimo_reconciliacoes to service_role;
grant all on public.biblioteca_emprestimo_reconciliacao_eventos to service_role;

drop policy if exists biblioteca_emprestimo_reconciliacoes_staff_select on public.biblioteca_emprestimo_reconciliacoes;
create policy biblioteca_emprestimo_reconciliacoes_staff_select
  on public.biblioteca_emprestimo_reconciliacoes for select to authenticated
  using (public.can_access_library_module('biblioteca'));
drop policy if exists biblioteca_emprestimo_reconciliacao_eventos_staff_select on public.biblioteca_emprestimo_reconciliacao_eventos;
create policy biblioteca_emprestimo_reconciliacao_eventos_staff_select
  on public.biblioteca_emprestimo_reconciliacao_eventos for select to authenticated
  using (public.can_access_library_module('biblioteca'));

create or replace function public.biblioteca_abrir_reconciliacao_emprestimo(
  p_emprestimo_id uuid,
  p_categoria text,
  p_resumo text,
  p_detalhes text
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_actor uuid := auth.uid();
  v_id uuid;
  v_resumo text := btrim(coalesce(p_resumo, ''));
  v_detalhes text := btrim(coalesce(p_detalhes, ''));
begin
  if v_actor is null or not public.has_system_permission('pode_biblioteca_operar') then
    raise insufficient_privilege using message = 'Permissão de operação da Biblioteca necessária.';
  end if;
  if p_emprestimo_id is null or not exists (select 1 from public.emprestimos where id = p_emprestimo_id) then
    raise no_data_found using message = 'Empréstimo não encontrado.';
  end if;
  if p_categoria not in ('dados_historicos','data_retirada','prazo_devolucao','devolucao','exemplar','pessoa','multa_financeiro','outro')
    or length(v_resumo) not between 10 and 200 or length(v_detalhes) not between 10 and 2000 then
    raise check_violation using message = 'Categoria, resumo ou detalhes da reconciliação são inválidos.';
  end if;

  insert into public.biblioteca_emprestimo_reconciliacoes (emprestimo_id, categoria, resumo, detalhes, criado_por)
  values (p_emprestimo_id, p_categoria, v_resumo, v_detalhes, v_actor)
  returning id into v_id;
  insert into public.biblioteca_emprestimo_reconciliacao_eventos (reconciliacao_id, tipo, dados, ator_id)
  values (v_id, 'aberta', jsonb_build_object('categoria', p_categoria, 'resumo', v_resumo, 'detalhes', v_detalhes), v_actor);
  return v_id;
end;
$$;

create or replace function public.biblioteca_resolver_reconciliacao_emprestimo(
  p_reconciliacao_id uuid,
  p_resolucao text
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_actor uuid := auth.uid();
  v_case public.biblioteca_emprestimo_reconciliacoes%rowtype;
  v_resolucao text := btrim(coalesce(p_resolucao, ''));
begin
  if v_actor is null or not public.has_system_permission('pode_biblioteca_operar') then
    raise insufficient_privilege using message = 'Permissão de operação da Biblioteca necessária.';
  end if;
  if length(v_resolucao) not between 10 and 2000 then
    raise check_violation using message = 'A resolução deve ter entre 10 e 2.000 caracteres.';
  end if;
  select * into v_case from public.biblioteca_emprestimo_reconciliacoes
  where id = p_reconciliacao_id for update;
  if not found then raise no_data_found using message = 'Reconciliação não encontrada.'; end if;
  if v_case.estado <> 'aberta' then
    raise check_violation using message = 'Esta reconciliação já foi encerrada.';
  end if;

  update public.biblioteca_emprestimo_reconciliacoes
  set estado = 'resolvida', resolvido_por = v_actor, resolvido_em = now(), resolucao = v_resolucao
  where id = p_reconciliacao_id;
  insert into public.biblioteca_emprestimo_reconciliacao_eventos (reconciliacao_id, tipo, dados, ator_id)
  values (p_reconciliacao_id, 'resolvida', jsonb_build_object('resolucao', v_resolucao), v_actor);
  return true;
end;
$$;

revoke all on function public.biblioteca_abrir_reconciliacao_emprestimo(uuid, text, text, text) from public, anon;
revoke all on function public.biblioteca_resolver_reconciliacao_emprestimo(uuid, text) from public, anon;
grant execute on function public.biblioteca_abrir_reconciliacao_emprestimo(uuid, text, text, text) to authenticated;
grant execute on function public.biblioteca_resolver_reconciliacao_emprestimo(uuid, text) to authenticated;

comment on table public.biblioteca_emprestimo_reconciliacoes is
  'Registro operacional de divergências históricas sem mutação do empréstimo ou de movimentos financeiros.';
comment on table public.biblioteca_emprestimo_reconciliacao_eventos is
  'Trilha append-only de abertura e resolução de reconciliações de circulação.';

commit;
