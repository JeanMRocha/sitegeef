\set ON_ERROR_STOP on
begin;

select id::text as financeiro_user_id from auth.users where email = 'fixture-financeiro@geef.local' \gset
select id::text as livraria_user_id from auth.users where email = 'fixture-livraria@geef.local' \gset
select id::text as biblioteca_user_id from auth.users where email = 'fixture-biblioteca@geef.local' \gset
select id::text as qa_pessoa_id from public.pessoas where status = 'ativo' order by id limit 1 \gset

-- 1) Livraria cria produto e venda pendente e gera cobrança Pix Stone.
set local role authenticated;
select set_config('request.jwt.claim.sub', :'livraria_user_id', true);

select ((public.store_create_product(
  p_titulo => 'Livro QA Stone Pix',
  p_autor => 'Autor QA',
  p_categoria => 'QA',
  p_capa_url => null,
  p_qtd_estoque => 4,
  p_estoque_minimo => 1,
  p_valor_custo => 20.00,
  p_valor_venda => 45.00,
  p_isbn => '9788500000992'
)).id)::text as qa_produto_id \gset

select (public.store_register_movement(
  p_produto_id => :'qa_produto_id'::uuid,
  p_pessoa_id => :'qa_pessoa_id'::uuid,
  p_tipo => 'venda',
  p_quantidade => 1,
  p_valor_unit => 45.00,
  p_valor_total => 45.00,
  p_forma_pagamento => null,
  p_status_pagamento => 'pendente',
  p_observacao => 'Venda Pix Stone QA'
)).id::text as qa_venda_id \gset

select ((public.store_create_pix_charge(
  p_movimento_livraria_id => :'qa_venda_id'::uuid,
  p_txid => 'GEEFQASTONEPIX000000000001',
  p_copia_e_cola => '00020126360014br.gov.bcb.pix0114sandbox@stone6304MOCK',
  p_expira_em => now() + interval '1 hour',
  p_provedor => 'stone'
)).id)::text as qa_charge_id \gset
reset role;

select set_config('qa.venda_id', :'qa_venda_id', true);

-- 2) Financeiro sincroniza saldo e extrato contendo o mesmo txid (e testa idempotência).
set local role authenticated;
select set_config('request.jwt.claim.sub', :'financeiro_user_id', true);

select public.finance_sync_bank_account_snapshot(
  p_provedor => 'stone',
  p_apelido => 'Conta Stone QA',
  p_conta_externa_id => 'stone-qa-001',
  p_ambiente => 'mock',
  p_saldo_disponivel => 1542.80,
  p_saldo_bloqueado => 50.00,
  p_sincronizado_em => now(),
  p_itens => jsonb_build_array(
    jsonb_build_object(
      'transacao_externa_id', 'ST-QA-PIX-001',
      'end_to_end_id', 'E16501555QA0001',
      'txid', 'GEEFQASTONEPIX000000000001',
      'tipo', 'credito',
      'valor', 45.00,
      'data_transacao', now(),
      'descricao', 'Pix recebido QA',
      'contraparte_nome', 'Leitor QA'
    ),
    jsonb_build_object(
      'transacao_externa_id', 'ST-QA-FEE-001',
      'tipo', 'debito',
      'valor', 3.50,
      'data_transacao', now(),
      'descricao', 'Tarifa QA'
    )
  )
) as sync_1 \gset

select public.finance_sync_bank_account_snapshot(
  p_provedor => 'stone',
  p_apelido => 'Conta Stone QA',
  p_conta_externa_id => 'stone-qa-001',
  p_ambiente => 'mock',
  p_saldo_disponivel => 1542.80,
  p_saldo_bloqueado => 50.00,
  p_sincronizado_em => now(),
  p_itens => jsonb_build_array(
    jsonb_build_object(
      'transacao_externa_id', 'ST-QA-PIX-001',
      'txid', 'GEEFQASTONEPIX000000000001',
      'tipo', 'credito',
      'valor', 45.00,
      'data_transacao', now(),
      'descricao', 'Pix recebido QA'
    )
  )
) as sync_2 \gset
reset role;

do $$
begin
  if (select count(*) from public.financeiro_extrato_bancario where transacao_externa_id in ('ST-QA-PIX-001', 'ST-QA-FEE-001')) <> 2 then
    raise exception 'Sincronização de extrato não respeitou idempotência';
  end if;
end;
$$;

-- 3) Confirmação de pagamento Pix (service_role) quita cobrança, venda, lança no razão e concilia automaticamente o extrato!
set local role service_role;
select public.store_confirm_pix_payment(
  p_txid => 'GEEFQASTONEPIX000000000001',
  p_end_to_end_id => 'E16501555QA0001',
  p_valor_pago => 45.00,
  p_transacao_externa_id => 'ST-QA-PIX-001'
);
-- Segunda chamada deve ser idempotente.
select public.store_confirm_pix_payment(
  p_txid => 'GEEFQASTONEPIX000000000001',
  p_end_to_end_id => 'E16501555QA0001',
  p_valor_pago => 45.00,
  p_transacao_externa_id => 'ST-QA-PIX-001'
);
reset role;

do $$
declare
  v_venda_status text;
  v_forma text;
  v_charge_status text;
  v_fin_count integer;
  v_fin_id uuid;
  v_ext_status text;
  v_ext_mov uuid;
begin
  select status_pagamento, forma_pagamento into v_venda_status, v_forma
  from public.movimentos_livraria where id = current_setting('qa.venda_id')::uuid;
  if v_venda_status <> 'pago' or v_forma <> 'pix' then
    raise exception 'Venda não foi quitada como pix: status=%, forma=%', v_venda_status, v_forma;
  end if;

  select status into v_charge_status
  from public.livraria_cobrancas_pix where txid = 'GEEFQASTONEPIX000000000001';
  if v_charge_status <> 'paga' then
    raise exception 'Cobrança Pix deveria estar paga, está %', v_charge_status;
  end if;

  select count(*), max(id::text)::uuid into v_fin_count, v_fin_id
  from public.movimentos_financeiros
  where origem_modulo = 'livraria'
    and origem_tipo = 'movimento_livraria'
    and origem_id = current_setting('qa.venda_id')::uuid;
  if v_fin_count <> 1 then
    raise exception 'Esperado 1 lançamento financeiro para a venda Pix, encontrado %', v_fin_count;
  end if;

  select status_conciliacao, movimento_financeiro_id into v_ext_status, v_ext_mov
  from public.financeiro_extrato_bancario where transacao_externa_id = 'ST-QA-PIX-001';
  if v_ext_status <> 'conciliado' or v_ext_mov <> v_fin_id then
    raise exception 'Item do extrato deveria estar conciliado automaticamente com o lançamento financeiro';
  end if;
end;
$$;

-- 4) Financeiro ignora tarifa pendente manualmente.
select id::text as qa_fee_ext_id from public.financeiro_extrato_bancario where transacao_externa_id = 'ST-QA-FEE-001' \gset
set local role authenticated;
select set_config('request.jwt.claim.sub', :'financeiro_user_id', true);
select public.finance_ignore_statement_entry(:'qa_fee_ext_id'::uuid);
reset role;

-- 5) RLS e permissões negativas.
set local role authenticated;
select set_config('request.jwt.claim.sub', :'livraria_user_id', true);
do $$
declare v_rows integer; v_denied boolean := false;
begin
  select count(*) into v_rows from public.financeiro_contas_bancarias;
  if v_rows <> 0 then raise exception 'Livraria conseguiu ler financeiro_contas_bancarias'; end if;
  select count(*) into v_rows from public.financeiro_extrato_bancario;
  if v_rows <> 0 then raise exception 'Livraria conseguiu ler financeiro_extrato_bancario'; end if;
  begin
    perform public.finance_sync_bank_account_snapshot('stone', 'X', 'x1', 'mock', 0, 0, now(), '[]'::jsonb);
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'Livraria executou finance_sync_bank_account_snapshot'; end if;
end;
$$;
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', :'biblioteca_user_id', true);
do $$
declare v_rows integer; v_denied boolean := false;
begin
  select count(*) into v_rows from public.livraria_cobrancas_pix;
  if v_rows <> 0 then raise exception 'Biblioteca conseguiu ler livraria_cobrancas_pix'; end if;
  begin
    perform public.store_confirm_pix_payment('GEEFQASTONEPIX000000000001', null, 45.00, null);
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'Biblioteca executou store_confirm_pix_payment'; end if;
end;
$$;
reset role;

set local role anon;
do $$
declare v_denied boolean := false;
begin
  begin
    perform public.store_confirm_pix_payment('GEEFQASTONEPIX000000000001', null, 45.00, null);
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'anon executou store_confirm_pix_payment'; end if;
end;
$$;
reset role;

rollback;
\echo 'Conta Stone, extrato idempotente, cobrança Pix Livraria, conciliação automática e RLS/RBAC validados.'
