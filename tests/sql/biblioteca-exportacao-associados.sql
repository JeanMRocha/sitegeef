\set ON_ERROR_STOP on
begin;

select id::text as admin_user_id from auth.users where email = 'fixture-admin@geef.local' \gset
select id::text as reader_user_id from auth.users where email = 'fixture-leitura@geef.local' \gset
select id::text as finance_user_id from auth.users where email = 'fixture-financeiro@geef.local' \gset
select id::text as consult_permission_id from public.rbac_permissions where permission_key = 'pode_biblioteca_consultar' \gset

do $$
begin
  if has_function_privilege('anon', 'public.biblioteca_exportar_associacoes_csv(text,integer,integer)', 'EXECUTE') then
    raise exception 'Anônimo recebeu execução da exportação de associados.';
  end if;
end;
$$;

set local role authenticated;
select set_config('request.jwt.claim.sub', :'admin_user_id', true);
select set_config('request.jwt.claims', '{"sub":"' || :'admin_user_id' || '","app_metadata":{"site_role":"administrador"}}', true);
do $$
begin
  perform * from public.biblioteca_exportar_associacoes_csv('QA pesquisa sem resultado', 1000, 0);
  begin
    perform * from public.biblioteca_exportar_associacoes_csv(null, 1001, 0);
    raise exception 'A exportação aceitou lote maior que mil linhas.';
  exception when check_violation then null;
  end;
  begin
    perform * from public.biblioteca_exportar_associacoes_csv(null, 1000, -1);
    raise exception 'A exportação aceitou offset negativo.';
  exception when check_violation then null;
  end;
  begin
    perform * from public.biblioteca_exportar_associacoes_csv(repeat('x', 121), 1000, 0);
    raise exception 'A exportação aceitou busca acima do limite.';
  exception when check_violation then null;
  end;
end;
$$;

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'admin_user_id', true);
select set_config('request.jwt.claims', '{"sub":"' || :'admin_user_id' || '","app_metadata":{"site_role":"administrador"}}', true);
select public.rbac_criar_papel(
  'custom:qa-exportacao-associados-consulta', 'QA exportação consulta', 'biblioteca', null,
  array[:'consult_permission_id'::uuid]
)::text as consult_role_id \gset
select public.rbac_set_user_role(:'reader_user_id'::uuid, :'consult_role_id'::uuid, true);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'reader_user_id', true);
select set_config('request.jwt.claims', '{"sub":"' || :'reader_user_id' || '","app_metadata":{"perfil":"leitor"}}', true);
do $$
begin
  if not public.has_system_permission('pode_biblioteca_consultar')
    or public.has_system_permission('pode_biblioteca_operar') then
    raise exception 'Fixture de consulta não ficou isolada da operação.';
  end if;
  begin
    perform * from public.biblioteca_exportar_associacoes_csv(null, 1000, 0);
    raise exception 'Perfil de consulta exportou dados pessoais em massa.';
  exception when insufficient_privilege then null;
  end;
end;
$$;

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'finance_user_id', true);
select set_config('request.jwt.claims', '{"sub":"' || :'finance_user_id' || '","app_metadata":{"perfil":"financeiro"}}', true);
do $$
begin
  begin
    perform * from public.biblioteca_exportar_associacoes_csv(null, 1000, 0);
    raise exception 'Perfil Financeiro exportou dados pessoais da Biblioteca.';
  exception when insufficient_privilege then null;
  end;
end;
$$;

reset role;
rollback;
\echo 'Exportação paginada, validação de lote e busca, negação a anônimo, consulta e Financeiro aprovadas; dados revertidos.'
