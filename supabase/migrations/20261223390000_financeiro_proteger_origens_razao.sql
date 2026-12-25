begin;

-- Origem e referência são gravadas somente pelas transações do módulo de origem.
drop policy if exists financeiro_movimentos_insert on public.movimentos_financeiros;
create policy financeiro_movimentos_insert on public.movimentos_financeiros
  for insert to authenticated
  with check (
    public.can_access_finance_module()
    and origem_modulo is null
    and origem_tipo is null
    and origem_id is null
  );

comment on policy financeiro_movimentos_insert on public.movimentos_financeiros is
  'Lançamentos manuais não podem declarar origem de outro módulo; integrações gravam origem por RPC transacional.';

commit;
