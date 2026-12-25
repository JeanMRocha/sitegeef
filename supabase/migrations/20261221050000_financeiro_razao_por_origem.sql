begin;

alter table public.movimentos_financeiros
  add column if not exists origem_modulo text,
  add column if not exists origem_tipo text,
  add column if not exists origem_id uuid;
alter table public.movimentos_financeiros
  add constraint movimentos_financeiros_origem_completa_check
  check (
    (origem_modulo is null and origem_tipo is null and origem_id is null)
    or (origem_modulo is not null and origem_tipo is not null and origem_id is not null)
  );
create unique index movimentos_financeiros_origem_uidx
  on public.movimentos_financeiros (origem_modulo, origem_tipo, origem_id)
  where origem_id is not null;

create or replace function public.can_access_finance_module()
returns boolean
language sql stable security definer
set search_path = pg_catalog, public, auth
as $$
  select exists (
    select 1 from public.usuarios_sistema usuario
    where usuario.id = auth.uid()
      and (usuario.perfil = 'administrador' or usuario.perfil = 'financeiro' or usuario.pode_financeiro is true)
  );
$$;
revoke all on function public.can_access_finance_module() from public, anon;
grant execute on function public.can_access_finance_module() to authenticated;

alter table public.movimentos_financeiros enable row level security;
alter table public.plano_contas enable row level security;
alter table public.centros_custo enable row level security;

drop policy if exists financeiro_movimentos_select on public.movimentos_financeiros;
create policy financeiro_movimentos_select on public.movimentos_financeiros
  for select to authenticated using (public.can_access_finance_module());
drop policy if exists financeiro_movimentos_insert on public.movimentos_financeiros;
create policy financeiro_movimentos_insert on public.movimentos_financeiros
  for insert to authenticated with check (public.can_access_finance_module());
drop policy if exists financeiro_movimentos_update on public.movimentos_financeiros;
create policy financeiro_movimentos_update on public.movimentos_financeiros
  for update to authenticated
  using (public.can_access_finance_module() and origem_id is null)
  with check (public.can_access_finance_module() and origem_id is null);
drop policy if exists financeiro_movimentos_delete on public.movimentos_financeiros;
create policy financeiro_movimentos_delete on public.movimentos_financeiros
  for delete to authenticated using (public.can_access_finance_module() and origem_id is null);

drop policy if exists financeiro_plano_contas_all on public.plano_contas;
create policy financeiro_plano_contas_all on public.plano_contas
  for all to authenticated
  using (public.can_access_finance_module())
  with check (public.can_access_finance_module());
drop policy if exists financeiro_centros_custo_all on public.centros_custo;
create policy financeiro_centros_custo_all on public.centros_custo
  for all to authenticated
  using (public.can_access_finance_module())
  with check (public.can_access_finance_module());

revoke all on public.movimentos_financeiros, public.plano_contas, public.centros_custo from anon;
grant select, insert, update, delete on public.movimentos_financeiros, public.plano_contas, public.centros_custo to authenticated;

alter function public.store_register_movement(uuid, uuid, text, integer, numeric, numeric, text, text, text)
  rename to store_register_movement_inventory;
revoke all on function public.store_register_movement_inventory(uuid, uuid, text, integer, numeric, numeric, text, text, text) from public, anon, authenticated;

create function public.store_register_movement(
  p_produto_id uuid, p_pessoa_id uuid, p_tipo text, p_quantidade integer,
  p_valor_unit numeric default null, p_valor_total numeric default null,
  p_forma_pagamento text default null, p_status_pagamento text default null,
  p_observacao text default null
)
returns public.movimentos_livraria
language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_movimento public.movimentos_livraria%rowtype;
  v_titulo text;
begin
  v_movimento := public.store_register_movement_inventory(
    p_produto_id, p_pessoa_id, p_tipo, p_quantidade, p_valor_unit,
    p_valor_total, p_forma_pagamento, p_status_pagamento, p_observacao
  );

  if v_movimento.tipo = 'venda'
    and v_movimento.status_pagamento = 'pago'
    and coalesce(v_movimento.valor_total, 0) > 0 then
    select titulo into v_titulo from public.produtos_livraria where id = v_movimento.produto_id;
    insert into public.movimentos_financeiros (
      tipo, categoria, descricao, valor, data, pessoa_id, lancado_por,
      origem_modulo, origem_tipo, origem_id
    ) values (
      'entrada', 'venda_livraria', 'Venda de livro: ' || coalesce(v_titulo, 'produto'),
      v_movimento.valor_total, v_movimento.criado_em::date, v_movimento.pessoa_id, auth.uid(),
      'livraria', 'movimento_livraria', v_movimento.id
    ) on conflict (origem_modulo, origem_tipo, origem_id) where origem_id is not null do nothing;
  end if;
  return v_movimento;
end;
$$;

revoke all on function public.store_register_movement(uuid, uuid, text, integer, numeric, numeric, text, text, text) from public, anon;
grant execute on function public.store_register_movement(uuid, uuid, text, integer, numeric, numeric, text, text, text) to authenticated;

commit;
