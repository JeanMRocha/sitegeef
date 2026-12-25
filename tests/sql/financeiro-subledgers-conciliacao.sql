\set ON_ERROR_STOP on
begin;

select id::text as financeiro_user_id from auth.users where email = 'fixture-financeiro@geef.local' \gset
select id::text as livraria_user_id from auth.users where email = 'fixture-livraria@geef.local' \gset
select id::text as biblioteca_user_id from auth.users where email = 'fixture-biblioteca@geef.local' \gset
select id::text as leitura_user_id from auth.users where email = 'fixture-leitura@geef.local' \gset
select id::text as qa_obra_id from public.obras where ativo order by id limit 1 \gset
select id::text as qa_pessoa_id from public.pessoas where status = 'ativo' order by id limit 1 \gset
select id::text as qa_emprestimo_id from public.emprestimos order by id limit 1 \gset

-- Cadastros sintéticos isolados para a transação (revertidos no rollback).
insert into public.plano_contas (codigo, nome, tipo, status)
values ('QA-REC-SUB-01', 'Receita Sintética Subledger QA', 'receita', 'ativo')
returning id::text as qa_conta_receita_id \gset

insert into public.plano_contas (codigo, nome, tipo, status)
values ('QA-DES-SUB-01', 'Despesa Sintética Subledger QA', 'despesa', 'ativo')
returning id::text as qa_conta_despesa_id \gset

insert into public.centros_custo (nome, ativo)
values ('Centro QA Subledger', true)
returning id::text as qa_centro_custo_id \gset

insert into public.biblioteca_fornecedores (nome, ativo)
values ('Fornecedor QA Subledger', true)
returning id::text as qa_fornecedor_id \gset

-- Multa sintética pendente (R$ 15,00) vinculada ao empréstimo existente.
insert into public.biblioteca_multas (emprestimo_id, pessoa_id, dias_atraso, valor_diario, valor_total, status)
values (:'qa_emprestimo_id'::uuid, :'qa_pessoa_id'::uuid, 3, 5.00, 15.00, 'pendente')
on conflict (emprestimo_id) do update set valor_total = 15.00, status = 'pendente', paga_em = null
returning id::text as qa_multa_id \gset

-- Pedido de aquisição sintético aprovado com 2 itens x R$ 40,00 = R$ 80,00.
insert into public.biblioteca_pedidos_aquisicao (numero, fornecedor_id, status, criado_por, aprovado_por, aprovado_em)
values ('QA-AQ-SUB-001', :'qa_fornecedor_id'::uuid, 'aprovado', :'biblioteca_user_id'::uuid, :'biblioteca_user_id'::uuid, now())
returning id::text as qa_pedido_id \gset

insert into public.biblioteca_itens_pedido_aquisicao (pedido_id, obra_id, quantidade_solicitada, preco_unitario)
values (:'qa_pedido_id'::uuid, :'qa_obra_id'::uuid, 2, 40.00);

-- 1) Financeiro configura contas/centros sintéticos de Livraria, Multas e Aquisições.
set local role authenticated;
select set_config('request.jwt.claim.sub', :'financeiro_user_id', true);

select public.finance_configure_livraria(:'qa_conta_receita_id'::uuid, :'qa_centro_custo_id'::uuid);
select public.finance_configure_biblioteca_multas(:'qa_conta_receita_id'::uuid, :'qa_centro_custo_id'::uuid);
select public.finance_configure_biblioteca_aquisicoes(:'qa_conta_despesa_id'::uuid, :'qa_centro_custo_id'::uuid);
reset role;

-- 2) Livraria cria produto sintético, registra venda pendente (sem razão) e recebe (com razão + idempotência).
set local role authenticated;
select set_config('request.jwt.claim.sub', :'livraria_user_id', true);

select ((public.store_create_product(
  p_titulo => 'Livro QA Subledger',
  p_autor => 'Autor QA',
  p_categoria => 'QA',
  p_capa_url => null,
  p_qtd_estoque => 5,
  p_estoque_minimo => 1,
  p_valor_custo => 15.00,
  p_valor_venda => 35.00,
  p_isbn => '9788500000991'
)).id)::text as qa_produto_id \gset

select (public.store_register_movement(
  p_produto_id => :'qa_produto_id'::uuid,
  p_pessoa_id => :'qa_pessoa_id'::uuid,
  p_tipo => 'venda',
  p_quantidade => 2,
  p_valor_unit => 35.00,
  p_valor_total => 70.00,
  p_forma_pagamento => null,
  p_status_pagamento => 'pendente',
  p_observacao => 'Venda pendente QA subledger'
)).id::text as qa_venda_id \gset
reset role;

select set_config('qa.venda_id', :'qa_venda_id', true);
select set_config('qa.conta_receita_id', :'qa_conta_receita_id', true);
select set_config('qa.conta_despesa_id', :'qa_conta_despesa_id', true);
select set_config('qa.centro_custo_id', :'qa_centro_custo_id', true);
select set_config('qa.multa_id', :'qa_multa_id', true);
select set_config('qa.pedido_id', :'qa_pedido_id', true);

do $$
begin
  if exists (
    select 1 from public.movimentos_financeiros
    where origem_modulo = 'livraria'
      and origem_tipo = 'movimento_livraria'
      and origem_id = current_setting('qa.venda_id')::uuid
  ) then
    raise exception 'Venda pendente não deve gerar lançamento no razão antes do recebimento';
  end if;
end;
$$;

set local role authenticated;
select set_config('request.jwt.claim.sub', :'livraria_user_id', true);
select public.store_receive_pending_sale(:'qa_venda_id'::uuid, 'pix');
-- Segunda chamada precisa ser idempotente.
select public.store_receive_pending_sale(:'qa_venda_id'::uuid, 'pix');
reset role;

do $$
declare
  v_count integer;
  v_mov public.movimentos_financeiros%rowtype;
begin
  select count(*) into v_count
  from public.movimentos_financeiros
  where origem_modulo = 'livraria'
    and origem_tipo = 'movimento_livraria'
    and origem_id = current_setting('qa.venda_id')::uuid;
  if v_count <> 1 then
    raise exception 'Esperado exatamente 1 lançamento no razão para venda da livraria, obtido %', v_count;
  end if;
  select * into v_mov
  from public.movimentos_financeiros
  where origem_modulo = 'livraria'
    and origem_tipo = 'movimento_livraria'
    and origem_id = current_setting('qa.venda_id')::uuid;
  if v_mov.valor <> 70.00 or v_mov.tipo <> 'entrada'
    or v_mov.conta_id <> current_setting('qa.conta_receita_id')::uuid
    or v_mov.centro_custo_id <> current_setting('qa.centro_custo_id')::uuid then
    raise exception 'Lançamento da venda divergente ou sem classificação contábil esperada';
  end if;
end;
$$;

-- 3) Biblioteca (Multas) -> pagamento parcial + idempotência + quitação + conciliação exata.
set local role authenticated;
select set_config('request.jwt.claim.sub', :'financeiro_user_id', true);

select public.biblioteca_registrar_pagamento_parcial_multa(
  :'qa_multa_id'::uuid, 5.00, 'pix', '11111111-1111-4111-8111-111111111111'::uuid
);
-- Repetição da mesma chave de idempotência.
select public.biblioteca_registrar_pagamento_parcial_multa(
  :'qa_multa_id'::uuid, 5.00, 'pix', '11111111-1111-4111-8111-111111111111'::uuid
);
-- Segunda parcela que quita o restante (R$ 10,00).
select public.biblioteca_registrar_pagamento_parcial_multa(
  :'qa_multa_id'::uuid, 10.00, 'dinheiro', '22222222-2222-4222-8222-222222222222'::uuid
);
reset role;

do $$
declare
  v_subledger numeric(12,2);
  v_razao numeric(12,2);
  v_status text;
  v_count_pag integer;
begin
  select status into v_status from public.biblioteca_multas where id = current_setting('qa.multa_id')::uuid;
  if v_status <> 'paga' then
    raise exception 'Multa deveria estar paga após quitação das parcelas, está %', v_status;
  end if;
  select count(*), coalesce(sum(valor), 0) into v_count_pag, v_subledger
  from public.biblioteca_multa_pagamentos where multa_id = current_setting('qa.multa_id')::uuid;
  select coalesce(sum(mf.valor), 0) into v_razao
  from public.movimentos_financeiros mf
  join public.biblioteca_multa_pagamentos p on p.id = mf.origem_id
  where mf.origem_modulo = 'biblioteca'
    and mf.origem_tipo = 'pagamento_multa_biblioteca'
    and p.multa_id = current_setting('qa.multa_id')::uuid;
  if v_count_pag <> 2 or v_subledger <> 15.00 or v_razao <> v_subledger then
    raise exception 'Conciliação de multas falhou: parcelas=%, subledger=%, razao=%', v_count_pag, v_subledger, v_razao;
  end if;
end;
$$;

-- 4) Biblioteca (Aquisições) -> pagamento + idempotência + conciliação exata.
set local role authenticated;
select set_config('request.jwt.claim.sub', :'financeiro_user_id', true);

select public.biblioteca_registrar_pagamento_aquisicao(
  :'qa_pedido_id'::uuid, 30.00, current_date, 'transferencia',
  '33333333-3333-4333-8333-333333333333'::uuid, 'REF-QA-01', 'Parcela 1 QA'
);
select public.biblioteca_registrar_pagamento_aquisicao(
  :'qa_pedido_id'::uuid, 30.00, current_date, 'transferencia',
  '33333333-3333-4333-8333-333333333333'::uuid, 'REF-QA-01', 'Parcela 1 QA'
);
select public.biblioteca_registrar_pagamento_aquisicao(
  :'qa_pedido_id'::uuid, 50.00, current_date, 'pix',
  '44444444-4444-4444-8444-444444444444'::uuid, 'REF-QA-02', 'Parcela 2 QA'
);
reset role;

do $$
declare
  v_subledger numeric(12,2);
  v_razao numeric(12,2);
  v_count_pag integer;
begin
  select count(*), coalesce(sum(valor), 0) into v_count_pag, v_subledger
  from public.biblioteca_aquisicao_pagamentos where pedido_id = current_setting('qa.pedido_id')::uuid;
  select coalesce(sum(mf.valor), 0) into v_razao
  from public.movimentos_financeiros mf
  join public.biblioteca_aquisicao_pagamentos p on p.id = mf.origem_id
  where mf.origem_modulo = 'biblioteca'
    and mf.origem_tipo = 'pagamento_aquisicao_biblioteca'
    and p.pedido_id = current_setting('qa.pedido_id')::uuid;
  if v_count_pag <> 2 or v_subledger <> 80.00 or v_razao <> v_subledger then
    raise exception 'Conciliação de aquisições falhou: parcelas=%, subledger=%, razao=%', v_count_pag, v_subledger, v_razao;
  end if;
end;
$$;

-- 5) Permissões negativas e proteção contra falsificação/mutação de origens integradas.
set local role authenticated;
select set_config('request.jwt.claim.sub', :'livraria_user_id', true);
do $$
declare v_rows integer; v_denied boolean := false;
begin
  select count(*) into v_rows from public.movimentos_financeiros;
  if v_rows <> 0 then raise exception 'Livraria conseguiu ler movimentos_financeiros (%)', v_rows; end if;
  begin
    insert into public.movimentos_financeiros (tipo, categoria, descricao, valor)
    values ('entrada', 'teste', 'Tentativa Livraria', 10.00);
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'Livraria conseguiu inserir em movimentos_financeiros'; end if;
end;
$$;
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', :'biblioteca_user_id', true);
do $$
declare v_rows integer; v_denied boolean := false;
begin
  select count(*) into v_rows from public.movimentos_livraria;
  if v_rows <> 0 then raise exception 'Biblioteca conseguiu ler movimentos_livraria (%)', v_rows; end if;
  begin
    insert into public.movimentos_financeiros (tipo, categoria, descricao, valor)
    values ('entrada', 'teste', 'Tentativa Biblioteca', 10.00);
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'Biblioteca conseguiu inserir em movimentos_financeiros'; end if;
end;
$$;
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', :'financeiro_user_id', true);
do $$
declare v_denied boolean := false; v_affected integer;
begin
  begin
    insert into public.movimentos_financeiros (tipo, categoria, descricao, valor, origem_modulo, origem_tipo, origem_id)
    values ('entrada', 'forjado', 'Tentativa origem forjada', 10.00, 'livraria', 'movimento_livraria', gen_random_uuid());
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'Financeiro conseguiu forjar origem de módulo em inserção manual'; end if;

  update public.movimentos_financeiros set valor = 999.00
  where origem_modulo = 'livraria' and origem_id = current_setting('qa.venda_id')::uuid;
  get diagnostics v_affected = row_count;
  if v_affected <> 0 then raise exception 'Financeiro conseguiu alterar lançamento de origem integrada'; end if;

  delete from public.movimentos_financeiros
  where origem_modulo = 'livraria' and origem_id = current_setting('qa.venda_id')::uuid;
  get diagnostics v_affected = row_count;
  if v_affected <> 0 then raise exception 'Financeiro conseguiu excluir lançamento de origem integrada'; end if;
end;
$$;
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', :'leitura_user_id', true);
do $$
declare v_denied boolean := false;
begin
  begin
    perform public.finance_configure_livraria(null, null);
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'Perfil leitura executou finance_configure_livraria'; end if;
  v_denied := false;
  begin
    perform public.store_receive_pending_sale(current_setting('qa.venda_id')::uuid, 'pix');
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'Perfil leitura executou store_receive_pending_sale'; end if;
end;
$$;
reset role;

set local role anon;
do $$
declare v_denied boolean := false;
begin
  begin
    perform public.store_receive_pending_sale(current_setting('qa.venda_id')::uuid, 'pix');
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'anon executou store_receive_pending_sale'; end if;
  v_denied := false;
  begin
    perform public.finance_configure_livraria(null, null);
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'anon executou finance_configure_livraria'; end if;
end;
$$;
reset role;

rollback;
\echo 'Subledgers Financeiro, Biblioteca (multas e aquisições) e Livraria validados: atomicidade, idempotência, conciliação e RBAC/RLS.'
