begin;

create table if not exists public.livraria_financeiro_configuracoes (
  id boolean primary key default true check (id is true),
  conta_receita_id uuid references public.plano_contas(id) on delete restrict,
  centro_custo_id uuid references public.centros_custo(id) on delete set null,
  atualizado_por uuid references auth.users(id) on delete set null,
  atualizado_em timestamptz not null default now()
);

alter table public.livraria_financeiro_configuracoes enable row level security;
revoke all on public.livraria_financeiro_configuracoes from anon, authenticated;
grant select on public.livraria_financeiro_configuracoes to authenticated;
drop policy if exists livraria_financeiro_config_select on public.livraria_financeiro_configuracoes;
create policy livraria_financeiro_config_select
  on public.livraria_financeiro_configuracoes for select to authenticated
  using (public.can_access_finance_module());

create or replace function public.livraria_aplicar_mapeamento_financeiro()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_conta_id uuid;
  v_centro_id uuid;
begin
  if new.origem_modulo is distinct from 'livraria' or new.origem_tipo is distinct from 'movimento_livraria' then return new; end if;
  select conta_receita_id, centro_custo_id into v_conta_id, v_centro_id
  from public.livraria_financeiro_configuracoes where id is true;
  if v_conta_id is not null or v_centro_id is not null then
    update public.movimentos_financeiros
      set conta_id = v_conta_id, centro_custo_id = v_centro_id
      where id = new.id;
    new.conta_id := v_conta_id;
    new.centro_custo_id := v_centro_id;
  end if;
  return new;
end;
$$;

drop trigger if exists movimentos_financeiros_livraria_mapping on public.movimentos_financeiros;
create trigger movimentos_financeiros_livraria_mapping
  after insert on public.movimentos_financeiros
  for each row execute function public.livraria_aplicar_mapeamento_financeiro();
revoke all on function public.livraria_aplicar_mapeamento_financeiro() from public, anon, authenticated;

create or replace function public.finance_configure_livraria(p_conta_receita_id uuid, p_centro_custo_id uuid default null)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if not public.can_access_finance_module() then
    raise insufficient_privilege using message = 'Acesso ao módulo Financeiro necessário.';
  end if;
  if p_conta_receita_id is not null and not exists (
    select 1 from public.plano_contas where id = p_conta_receita_id and tipo = 'receita' and status = 'ativo'
  ) then
    raise check_violation using message = 'Selecione uma conta de receita ativa.';
  end if;
  if p_centro_custo_id is not null and not exists (
    select 1 from public.centros_custo where id = p_centro_custo_id and ativo is true
  ) then
    raise check_violation using message = 'Selecione um centro de custo ativo.';
  end if;
  insert into public.livraria_financeiro_configuracoes (id, conta_receita_id, centro_custo_id, atualizado_por, atualizado_em)
  values (true, p_conta_receita_id, p_centro_custo_id, auth.uid(), now())
  on conflict (id) do update set conta_receita_id = excluded.conta_receita_id,
    centro_custo_id = excluded.centro_custo_id, atualizado_por = excluded.atualizado_por, atualizado_em = excluded.atualizado_em;
  update public.movimentos_financeiros
    set conta_id = p_conta_receita_id, centro_custo_id = p_centro_custo_id
    where origem_modulo = 'livraria' and origem_tipo = 'movimento_livraria';
  return true;
end;
$$;

revoke all on function public.finance_configure_livraria(uuid, uuid) from public, anon;
grant execute on function public.finance_configure_livraria(uuid, uuid) to authenticated;

commit;
