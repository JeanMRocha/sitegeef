\set ON_ERROR_STOP on
begin;

select id::text as admin_user_id from auth.users where email = 'fixture-admin@geef.local' \gset
select id::text as biblioteca_user_id from auth.users where email = 'fixture-biblioteca@geef.local' \gset
insert into public.biblioteca_fornecedores (nome, ativo) values ('Fornecedor Alçadas QA', true)
on conflict (nome_normalizado) do update set ativo = true;
select id::text as supplier_id from public.biblioteca_fornecedores where nome_normalizado = 'fornecedor alçadas qa' \gset
select id::text as work_id from public.obras where ativo order by titulo limit 1 \gset

set local role authenticated;
select set_config('request.jwt.claim.sub', :'biblioteca_user_id', true);
select set_config('request.jwt.claims', '{"sub":"' || :'biblioteca_user_id' || '","app_metadata":{"pode_biblioteca":true}}', true);
do $$
begin
  begin
    perform public.biblioteca_aquisicao_alcada_salvar(null, 'Faixa não autorizada QA', 10);
    raise exception 'Operador da Biblioteca configurou alçadas RBAC.';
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
select set_config('qa.lower_tier_id', public.biblioteca_aquisicao_alcada_salvar(null, 'Direção', 10)::text, true);
select set_config('qa.upper_tier_id', public.biblioteca_aquisicao_alcada_salvar(null, 'Conselho', 20)::text, true);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'biblioteca_user_id', true);
select set_config('request.jwt.claims', '{"sub":"' || :'biblioteca_user_id' || '","app_metadata":{"pode_biblioteca":true}}', true);
do $$
begin
  if (select count(*) from public.biblioteca_aquisicao_alcadas where ativo) <> 2 then
    raise exception 'Operador de consulta não conseguiu ler as alçadas ativas.';
  end if;
end;
$$;

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'admin_user_id', true);
select set_config('request.jwt.claims', '{"sub":"' || :'admin_user_id' || '","app_metadata":{"site_role":"administrador"}}', true);
do $$
begin
  if has_table_privilege('authenticated', 'public.biblioteca_aquisicao_alcadas', 'INSERT')
    or has_table_privilege('authenticated', 'public.biblioteca_aquisicao_alcadas', 'UPDATE')
    or has_table_privilege('authenticated', 'public.biblioteca_aquisicao_alcadas_eventos', 'INSERT') then
    raise exception 'A sessão autenticada recebeu escrita direta em alçadas ou auditoria.';
  end if;
  if (select count(*) from public.biblioteca_aquisicao_alcadas_eventos where alcada_id in (
    current_setting('qa.lower_tier_id')::uuid, current_setting('qa.upper_tier_id')::uuid
  ) and acao = 'criada') <> 2 then
    raise exception 'A criação das alçadas não foi auditada.';
  end if;
end;
$$;

select public.rbac_set_permission_override(
  :'admin_user_id'::uuid,
  (select id from public.rbac_permissions where permission_key = (select permission_key from public.biblioteca_aquisicao_alcadas where id = current_setting('qa.upper_tier_id')::uuid)),
  false
);
select public.biblioteca_pedido_aquisicao_criar(:'supplier_id'::uuid, 'Teste de alçada de aprovação')::text as qa_order_id \gset
select set_config('qa.order_id', :'qa_order_id', true);
select public.biblioteca_pedido_aquisicao_adicionar_item(current_setting('qa.order_id')::uuid, :'work_id'::uuid, 1, 15)::text as qa_order_item_id \gset
select public.biblioteca_pedido_aquisicao_registrar_cotacao(
  current_setting('qa.order_id')::uuid, :'supplier_id'::uuid, current_date + 30, 6,
  'Frete considerado no teto', jsonb_build_array(jsonb_build_object('item_id', :'qa_order_item_id'::uuid, 'preco_unitario', 9))
)::text as qa_quote_id \gset
select public.biblioteca_pedido_aquisicao_selecionar_cotacao(:'qa_quote_id'::uuid);
select public.biblioteca_pedido_aquisicao_transicionar(current_setting('qa.order_id')::uuid, 'solicitar');
do $$
begin
  begin
    perform public.biblioteca_pedido_aquisicao_transicionar(current_setting('qa.order_id')::uuid, 'aprovar');
    raise exception 'Pedido acima da primeira faixa foi aprovado sem a permissão da alçada superior.';
  exception when insufficient_privilege then null;
  end;
  if (select status from public.biblioteca_pedidos_aquisicao where id = current_setting('qa.order_id')::uuid) <> 'solicitado' then
    raise exception 'A aprovação negada alterou a situação do pedido.';
  end if;
end;
$$;
select public.rbac_set_permission_override(
  :'admin_user_id'::uuid,
  (select id from public.rbac_permissions where permission_key = (select permission_key from public.biblioteca_aquisicao_alcadas where id = current_setting('qa.upper_tier_id')::uuid)),
  true
);
select public.biblioteca_pedido_aquisicao_transicionar(current_setting('qa.order_id')::uuid, 'aprovar');

select public.biblioteca_pedido_aquisicao_criar(:'supplier_id'::uuid, 'Teste de teto sem cobertura')::text as qa_out_of_range_order_id \gset
select set_config('qa.out_of_range_order_id', :'qa_out_of_range_order_id', true);
select public.biblioteca_pedido_aquisicao_adicionar_item(current_setting('qa.out_of_range_order_id')::uuid, :'work_id'::uuid, 1, 25);
select public.biblioteca_pedido_aquisicao_transicionar(current_setting('qa.out_of_range_order_id')::uuid, 'solicitar');
do $$
begin
  begin
    perform public.biblioteca_pedido_aquisicao_transicionar(current_setting('qa.out_of_range_order_id')::uuid, 'aprovar');
    raise exception 'Pedido acima de todas as alçadas foi aprovado.';
  exception when check_violation then null;
  end;
end;
$$;

select public.biblioteca_aquisicao_alcada_desativar(current_setting('qa.lower_tier_id')::uuid);
select public.biblioteca_aquisicao_alcada_desativar(current_setting('qa.upper_tier_id')::uuid);
select public.biblioteca_pedido_aquisicao_criar(:'supplier_id'::uuid, 'Compatibilidade sem política configurada')::text as qa_no_tiers_order_id \gset
select set_config('qa.no_tiers_order_id', :'qa_no_tiers_order_id', true);
select public.biblioteca_pedido_aquisicao_adicionar_item(current_setting('qa.no_tiers_order_id')::uuid, :'work_id'::uuid, 1, null);
select public.biblioteca_pedido_aquisicao_transicionar(current_setting('qa.no_tiers_order_id')::uuid, 'solicitar');
select public.biblioteca_pedido_aquisicao_transicionar(current_setting('qa.no_tiers_order_id')::uuid, 'aprovar');

do $$
begin
  if (select status from public.biblioteca_pedidos_aquisicao where id = current_setting('qa.order_id')::uuid) <> 'aprovado'
    or (select status from public.biblioteca_pedidos_aquisicao where id = current_setting('qa.out_of_range_order_id')::uuid) <> 'solicitado'
    or (select status from public.biblioteca_pedidos_aquisicao where id = current_setting('qa.no_tiers_order_id')::uuid) <> 'aprovado' then
    raise exception 'Estado final dos pedidos não corresponde às regras de alçada.';
  end if;
  if (select count(*) from public.biblioteca_aquisicao_alcadas_eventos where alcada_id in (
    current_setting('qa.lower_tier_id')::uuid, current_setting('qa.upper_tier_id')::uuid
  ) and acao = 'desativada') <> 2 then
    raise exception 'A desativação das alçadas não foi auditada.';
  end if;
end;
$$;

rollback;
\echo 'Aquisições: configuração administrativa, permissões RBAC por faixa, teto sem cobertura, auditoria e compatibilidade sem faixas aprovados.'
