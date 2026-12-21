begin;

alter table public.biblioteca_configuracoes
  add column if not exists multa_atraso_dia numeric(10,2) not null default 0 check (multa_atraso_dia >= 0),
  add column if not exists multa_atraso_maxima numeric(10,2) not null default 0 check (multa_atraso_maxima >= 0);

create table if not exists public.biblioteca_multas (
  id uuid primary key default gen_random_uuid(),
  emprestimo_id uuid not null unique references public.emprestimos(id) on delete restrict,
  pessoa_id uuid not null references public.pessoas(id) on delete restrict,
  dias_atraso integer not null check (dias_atraso > 0),
  valor_diario numeric(10,2) not null check (valor_diario >= 0),
  valor_total numeric(10,2) not null check (valor_total > 0),
  status text not null default 'pendente' check (status in ('pendente', 'paga')),
  criada_em timestamptz not null default now(),
  paga_em timestamptz,
  forma_pagamento text
);
create index if not exists biblioteca_multas_status_idx on public.biblioteca_multas (status, criada_em desc);
alter table public.biblioteca_multas enable row level security;
revoke all on public.biblioteca_multas from anon, authenticated;
grant select on public.biblioteca_multas to authenticated;
drop policy if exists biblioteca_multas_staff_select on public.biblioteca_multas;
create policy biblioteca_multas_staff_select on public.biblioteca_multas
  for select to authenticated
  using (public.can_access_library_module('biblioteca') or public.can_access_finance_module());
drop policy if exists biblioteca_multas_reader_own_select on public.biblioteca_multas;
create policy biblioteca_multas_reader_own_select on public.biblioteca_multas
  for select to authenticated
  using (exists (
    select 1 from public.usuarios_sistema usuario
    where usuario.id = auth.uid() and usuario.pessoa_id = biblioteca_multas.pessoa_id
  ));

create or replace function public.biblioteca_criar_multa_atraso()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_taxa numeric(10,2);
  v_maximo numeric(10,2);
  v_dias integer;
  v_valor numeric(10,2);
begin
  if old.status is distinct from 'em_aberto' or new.status is distinct from 'devolvido' then return new; end if;
  v_dias := greatest(0, coalesce(new.data_devolucao, current_date) - old.prazo_devolucao);
  if v_dias <= 0 then return new; end if;
  select multa_atraso_dia, multa_atraso_maxima into v_taxa, v_maximo
    from public.biblioteca_configuracoes where id is true;
  if coalesce(v_taxa, 0) <= 0 then return new; end if;
  v_valor := round(v_dias * v_taxa, 2);
  if coalesce(v_maximo, 0) > 0 then v_valor := least(v_valor, v_maximo); end if;
  if v_valor <= 0 then return new; end if;
  insert into public.biblioteca_multas (emprestimo_id, pessoa_id, dias_atraso, valor_diario, valor_total)
  values (new.id, new.pessoa_id, v_dias, v_taxa, v_valor)
  on conflict (emprestimo_id) do nothing;
  return new;
end;
$$;
drop trigger if exists emprestimos_criar_multa_atraso on public.emprestimos;
create trigger emprestimos_criar_multa_atraso
  after update of status on public.emprestimos
  for each row execute function public.biblioteca_criar_multa_atraso();
revoke all on function public.biblioteca_criar_multa_atraso() from public, anon, authenticated;

create table if not exists public.biblioteca_financeiro_configuracoes (
  id boolean primary key default true check (id is true),
  conta_receita_id uuid references public.plano_contas(id) on delete restrict,
  centro_custo_id uuid references public.centros_custo(id) on delete set null,
  atualizado_por uuid references auth.users(id) on delete set null,
  atualizado_em timestamptz not null default now()
);
alter table public.biblioteca_financeiro_configuracoes enable row level security;
revoke all on public.biblioteca_financeiro_configuracoes from anon, authenticated;
grant select on public.biblioteca_financeiro_configuracoes to authenticated;
drop policy if exists biblioteca_financeiro_config_select on public.biblioteca_financeiro_configuracoes;
create policy biblioteca_financeiro_config_select on public.biblioteca_financeiro_configuracoes
  for select to authenticated using (public.can_access_finance_module());

create or replace function public.finance_configure_biblioteca_multas(p_conta_receita_id uuid, p_centro_custo_id uuid default null)
returns boolean
language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if not public.can_access_finance_module() then
    raise insufficient_privilege using message = 'Acesso ao módulo Financeiro necessário.';
  end if;
  if p_conta_receita_id is not null and not exists (
    select 1 from public.plano_contas where id = p_conta_receita_id and tipo = 'receita' and status = 'ativo'
  ) then raise check_violation using message = 'Selecione uma conta de receita ativa.'; end if;
  if p_centro_custo_id is not null and not exists (
    select 1 from public.centros_custo where id = p_centro_custo_id and ativo is true
  ) then raise check_violation using message = 'Selecione um centro de custo ativo.'; end if;
  insert into public.biblioteca_financeiro_configuracoes (id, conta_receita_id, centro_custo_id, atualizado_por, atualizado_em)
  values (true, p_conta_receita_id, p_centro_custo_id, auth.uid(), now())
  on conflict (id) do update set conta_receita_id = excluded.conta_receita_id,
    centro_custo_id = excluded.centro_custo_id, atualizado_por = excluded.atualizado_por, atualizado_em = excluded.atualizado_em;
  update public.movimentos_financeiros
    set conta_id = p_conta_receita_id, centro_custo_id = p_centro_custo_id
    where origem_modulo = 'biblioteca' and origem_tipo = 'multa_biblioteca';
  return true;
end;
$$;

create or replace function public.biblioteca_registrar_pagamento_multa(p_multa_id uuid, p_forma_pagamento text)
returns boolean
language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_multa public.biblioteca_multas%rowtype;
  v_conta_id uuid;
  v_centro_id uuid;
begin
  if not public.can_access_finance_module() then
    raise insufficient_privilege using message = 'Acesso ao módulo Financeiro necessário.';
  end if;
  if nullif(trim(p_forma_pagamento), '') is null then raise check_violation using message = 'Informe a forma de pagamento.'; end if;
  select * into v_multa from public.biblioteca_multas where id = p_multa_id for update;
  if not found then raise check_violation using message = 'Multa não encontrada.'; end if;
  if v_multa.status = 'paga' then
    return exists (select 1 from public.movimentos_financeiros where origem_modulo = 'biblioteca' and origem_tipo = 'multa_biblioteca' and origem_id = v_multa.id);
  end if;
  select conta_receita_id, centro_custo_id into v_conta_id, v_centro_id
    from public.biblioteca_financeiro_configuracoes where id is true;
  update public.biblioteca_multas set status = 'paga', paga_em = now(), forma_pagamento = trim(p_forma_pagamento) where id = v_multa.id;
  insert into public.movimentos_financeiros (
    tipo, conta_id, categoria, descricao, valor, data, centro_custo_id,
    pessoa_id, lancado_por, origem_modulo, origem_tipo, origem_id
  ) values (
    'entrada', v_conta_id, 'multa_biblioteca', 'Multa de atraso da Biblioteca', v_multa.valor_total,
    current_date, v_centro_id, v_multa.pessoa_id, auth.uid(), 'biblioteca', 'multa_biblioteca', v_multa.id
  ) on conflict (origem_modulo, origem_tipo, origem_id) where origem_id is not null do nothing;
  return true;
end;
$$;

revoke all on function public.finance_configure_biblioteca_multas(uuid, uuid) from public, anon;
revoke all on function public.biblioteca_registrar_pagamento_multa(uuid, text) from public, anon;
grant execute on function public.finance_configure_biblioteca_multas(uuid, uuid) to authenticated;
grant execute on function public.biblioteca_registrar_pagamento_multa(uuid, text) to authenticated;

commit;
