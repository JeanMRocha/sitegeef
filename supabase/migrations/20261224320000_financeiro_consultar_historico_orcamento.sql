begin;

drop function if exists public.finance_listar_orcamentos_biblioteca();
create function public.finance_listar_orcamentos_biblioteca()
returns table (
  id uuid, nome text, periodo_inicio date, periodo_fim date, limite numeric,
  centro_custo_id uuid, centro_custo text, ativo boolean,
  valor_utilizado numeric, valor_pago numeric, valor_reservado numeric, saldo_disponivel numeric,
  historico jsonb
)
language plpgsql stable security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if not public.can_access_finance_module() then
    raise insufficient_privilege using message = 'Acesso ao módulo Financeiro necessário.';
  end if;
  return query
  select budget.id, budget.nome, budget.periodo_inicio, budget.periodo_fim, budget.limite,
    budget.centro_custo_id, center.nome, budget.ativo,
    coalesce(sum(case when commitment.liberado_em is null
      then commitment.valor_total else commitment.valor_pago end), 0)::numeric(12,2),
    coalesce(sum(commitment.valor_pago), 0)::numeric(12,2),
    coalesce(sum(case when commitment.liberado_em is null
      then commitment.valor_total - commitment.valor_pago else 0 end), 0)::numeric(12,2),
    (budget.limite - coalesce(sum(case when commitment.liberado_em is null
      then commitment.valor_total else commitment.valor_pago end), 0))::numeric(12,2),
    jsonb_build_object(
      'orcamento', coalesce((
        select jsonb_agg(jsonb_build_object(
          'acao', event.acao, 'realizado_em', event.realizado_em
        ) order by event.realizado_em desc, event.id desc)
        from public.financeiro_orcamento_eventos event where event.orcamento_id = budget.id
      ), '[]'::jsonb),
      'compromissos', coalesce((
        select jsonb_agg(jsonb_build_object(
          'acao', event.acao, 'valor', event.valor, 'realizado_em', event.realizado_em,
          'pedido_id', event.pedido_aquisicao_id, 'pedido_numero', pedido.numero
        ) order by event.realizado_em desc, event.id desc)
        from public.financeiro_orcamento_compromisso_eventos event
        join public.financeiro_orcamento_compromissos compromisso on compromisso.id = event.compromisso_id
        join public.biblioteca_pedidos_aquisicao pedido on pedido.id = event.pedido_aquisicao_id
        where compromisso.orcamento_id = budget.id
      ), '[]'::jsonb)
    )
  from public.financeiro_orcamentos budget
  left join public.centros_custo center on center.id = budget.centro_custo_id
  left join public.financeiro_orcamento_compromissos commitment on commitment.orcamento_id = budget.id
  where budget.modulo = 'biblioteca_aquisicoes'
  group by budget.id, center.nome
  order by budget.periodo_inicio desc, budget.nome;
end;
$$;

revoke all on function public.finance_listar_orcamentos_biblioteca() from public, anon;
grant execute on function public.finance_listar_orcamentos_biblioteca() to authenticated;

commit;
