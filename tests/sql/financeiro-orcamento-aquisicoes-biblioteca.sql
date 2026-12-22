\set ON_ERROR_STOP on
begin;

select id::text as admin_user_id from auth.users where email = 'fixture-admin@geef.local' \gset
select id::text as biblioteca_user_id from auth.users where email = 'fixture-biblioteca@geef.local' \gset
insert into public.biblioteca_fornecedores (nome, ativo) values ('Fornecedor Orçamento QA', true)
on conflict (nome_normalizado) do update set ativo = true;
select id::text as supplier_id from public.biblioteca_fornecedores where nome_normalizado = 'fornecedor orçamento qa' \gset
select id::text as work_id from public.obras where ativo order by titulo limit 1 \gset
select id::text as expense_account_id from public.plano_contas where tipo = 'despesa' and status = 'ativo' order by codigo limit 1 \gset

set local role authenticated;
select set_config('request.jwt.claim.sub', :'biblioteca_user_id', true);
select set_config('request.jwt.claims', '{"sub":"' || :'biblioteca_user_id' || '","app_metadata":{"pode_biblioteca":true}}', true);
do $$
begin
  if has_table_privilege('authenticated', 'public.financeiro_orcamentos', 'INSERT')
    or has_table_privilege('authenticated', 'public.financeiro_orcamentos', 'UPDATE')
    or (select count(*) from public.financeiro_orcamentos) <> 0 then
    raise exception 'A Biblioteca recebeu escrita ou leitura de orçamento financeiro.';
  end if;
  begin
    perform public.finance_orcamento_biblioteca_salvar(null, 'Orçamento sem permissão', current_date, current_date, 100, null);
    raise exception 'Perfil Biblioteca alterou orçamento financeiro.';
  exception when insufficient_privilege then null;
  end;
end;
$$;

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'admin_user_id', true);
select set_config('request.jwt.claims', '{"sub":"' || :'admin_user_id' || '","app_metadata":{"site_role":"administrador"}}', true);
do $$
declare v_id uuid;
begin
  for v_id in select id from public.biblioteca_aquisicao_alcadas where ativo loop
    perform public.biblioteca_aquisicao_alcada_desativar(v_id);
  end loop;
  perform public.biblioteca_definir_minimo_cotacoes_aquisicao(0);
end;
$$;
select public.finance_configure_biblioteca_aquisicoes(:'expense_account_id'::uuid, null);
select public.finance_orcamento_biblioteca_salvar(null, 'QA Aquisições', current_date, current_date, 20, null)::text as qa_budget_id \gset
select set_config('qa.budget_id', :'qa_budget_id', true);

select public.biblioteca_pedido_aquisicao_criar(:'supplier_id'::uuid, 'Compromisso orçamentário parcial')::text as qa_paid_order_id \gset
select set_config('qa.paid_order_id', :'qa_paid_order_id', true);
select public.biblioteca_pedido_aquisicao_adicionar_item(current_setting('qa.paid_order_id')::uuid, :'work_id'::uuid, 1, 13);
select public.biblioteca_pedido_aquisicao_transicionar(current_setting('qa.paid_order_id')::uuid, 'solicitar');
select public.biblioteca_pedido_aquisicao_transicionar(current_setting('qa.paid_order_id')::uuid, 'aprovar');
select public.biblioteca_registrar_pagamento_aquisicao(
  current_setting('qa.paid_order_id')::uuid, 4, current_date, 'pix', gen_random_uuid(), 'QA parcial', null
);

do $$
declare v_utilizado numeric; v_pago numeric; v_reservado numeric; v_disponivel numeric;
begin
  select valor_utilizado, valor_pago, valor_reservado, saldo_disponivel
    into v_utilizado, v_pago, v_reservado, v_disponivel
    from public.finance_listar_orcamentos_biblioteca() where id = current_setting('qa.budget_id')::uuid;
  if v_utilizado <> 13 or v_pago <> 4 or v_reservado <> 9 or v_disponivel <> 7 then
    raise exception 'Pagamento parcial não converteu reserva em realizado: usado %, pago %, reservado %, livre %.',
      v_utilizado, v_pago, v_reservado, v_disponivel;
  end if;
  if (select valor_pago from public.financeiro_orcamento_compromissos
      where pedido_aquisicao_id = current_setting('qa.paid_order_id')::uuid) <> 4 then
    raise exception 'O compromisso não recebeu o pagamento conciliado.';
  end if;
  if (select count(*) from public.financeiro_orcamento_compromisso_eventos evento
      join public.financeiro_orcamento_compromissos commitment on commitment.id = evento.compromisso_id
      where commitment.pedido_aquisicao_id = current_setting('qa.paid_order_id')::uuid
        and evento.acao in ('reservado', 'pagamento')) <> 2 then
    raise exception 'Reserva e pagamento não foram registrados na auditoria do compromisso.';
  end if;
end;
$$;

select public.biblioteca_pedido_aquisicao_criar(:'supplier_id'::uuid, 'Pedido excede saldo restante')::text as qa_limited_order_id \gset
select set_config('qa.limited_order_id', :'qa_limited_order_id', true);
select public.biblioteca_pedido_aquisicao_adicionar_item(current_setting('qa.limited_order_id')::uuid, :'work_id'::uuid, 1, 8);
select public.biblioteca_pedido_aquisicao_transicionar(current_setting('qa.limited_order_id')::uuid, 'solicitar');
do $$
begin
  begin
    perform public.biblioteca_pedido_aquisicao_transicionar(current_setting('qa.limited_order_id')::uuid, 'aprovar');
    raise exception 'O pedido excedeu o orçamento sem bloqueio.';
  exception when check_violation then null;
  end;
  if (select status from public.biblioteca_pedidos_aquisicao
      where id = current_setting('qa.limited_order_id')::uuid) <> 'solicitado' then
    raise exception 'A recusa orçamentária alterou o estado do pedido.';
  end if;
end;
$$;

select public.biblioteca_pedido_aquisicao_transicionar(
  current_setting('qa.paid_order_id')::uuid, 'cancelar', 'Liberação parcial de QA'
);
select public.biblioteca_pedido_aquisicao_transicionar(current_setting('qa.limited_order_id')::uuid, 'aprovar');
do $$
declare v_utilizado numeric; v_pago numeric; v_reservado numeric; v_disponivel numeric;
begin
  select valor_utilizado, valor_pago, valor_reservado, saldo_disponivel
    into v_utilizado, v_pago, v_reservado, v_disponivel
    from public.finance_listar_orcamentos_biblioteca() where id = current_setting('qa.budget_id')::uuid;
  if v_utilizado <> 12 or v_pago <> 4 or v_reservado <> 8 or v_disponivel <> 8 then
    raise exception 'Cancelamento não liberou somente o saldo não pago: usado %, pago %, reservado %, livre %.',
      v_utilizado, v_pago, v_reservado, v_disponivel;
  end if;
  if (select count(*) from public.financeiro_orcamento_compromisso_eventos evento
      join public.financeiro_orcamento_compromissos commitment on commitment.id = evento.compromisso_id
      where commitment.pedido_aquisicao_id = current_setting('qa.paid_order_id')::uuid
        and evento.acao = 'liberado' and evento.valor = 9) <> 1 then
    raise exception 'A liberação do saldo não pago não foi auditada.';
  end if;
end;
$$;

do $$
begin
  begin
    perform public.finance_orcamento_biblioteca_salvar(null, 'Sobreposto', current_date, current_date, 50, null);
    raise exception 'Foi criado orçamento ativo sobreposto.';
  exception when unique_violation then null;
  end;
  begin
    perform public.finance_orcamento_biblioteca_salvar(
      current_setting('qa.budget_id')::uuid, 'Limite abaixo do uso', current_date, current_date, 11, null
    );
    raise exception 'O limite foi reduzido abaixo do valor utilizado.';
  exception when check_violation then null;
  end;
end;
$$;

select public.finance_orcamento_biblioteca_desativar(current_setting('qa.budget_id')::uuid);
select public.biblioteca_pedido_aquisicao_criar(:'supplier_id'::uuid, 'Sem política de orçamento')::text as qa_unbudgeted_order_id \gset
select set_config('qa.unbudgeted_order_id', :'qa_unbudgeted_order_id', true);
select public.biblioteca_pedido_aquisicao_adicionar_item(current_setting('qa.unbudgeted_order_id')::uuid, :'work_id'::uuid, 1, 100);
select public.biblioteca_pedido_aquisicao_transicionar(current_setting('qa.unbudgeted_order_id')::uuid, 'solicitar');
select public.biblioteca_pedido_aquisicao_transicionar(current_setting('qa.unbudgeted_order_id')::uuid, 'aprovar');
do $$
declare v_history jsonb;
begin
  if exists (select 1 from public.financeiro_orcamento_compromissos
      where pedido_aquisicao_id = current_setting('qa.unbudgeted_order_id')::uuid) then
    raise exception 'Pedido sem orçamento ativo criou compromisso indevido.';
  end if;
  if (select count(*) from public.financeiro_orcamento_eventos
      where orcamento_id = current_setting('qa.budget_id')::uuid and acao in ('criado', 'desativado')) <> 2 then
    raise exception 'Criação e desativação do orçamento não foram auditadas.';
  end if;
  select historico into v_history from public.finance_listar_orcamentos_biblioteca()
    where id = current_setting('qa.budget_id')::uuid;
  if jsonb_array_length(v_history->'orcamento') <> 2
    or jsonb_array_length(v_history->'compromissos') <> 4 then
    raise exception 'A consulta do histórico financeiro não retornou eventos de orçamento e compromissos.';
  end if;
  if has_table_privilege('authenticated', 'public.financeiro_orcamento_compromissos', 'INSERT')
    or has_table_privilege('authenticated', 'public.financeiro_orcamento_eventos', 'UPDATE')
    or has_table_privilege('authenticated', 'public.financeiro_orcamento_compromisso_eventos', 'INSERT') then
    raise exception 'A sessão autenticada recebeu escrita direta em compromissos ou auditoria.';
  end if;
end;
$$;

rollback;
\echo 'Orçamento da Biblioteca: RLS, compromissos, pagamento parcial, liberação por cancelamento, sobreposição e compatibilidade sem política aprovados.'
