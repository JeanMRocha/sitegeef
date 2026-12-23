\set ON_ERROR_STOP on
begin;

select id::text as admin_user_id from auth.users where email = 'fixture-admin@geef.local' \gset
select id::text as qa_user_id from auth.users where email = 'fixture-leitura@geef.local' \gset
select id::text as biblioteca_permission_id from public.rbac_permissions where permission_key = 'pode_biblioteca' \gset
select id::text as escalas_permission_id from public.rbac_permissions where permission_key = 'pode_escalas' \gset
select id::text as system_role_id from public.rbac_roles where role_key = 'perfil:administrador' \gset

set local role authenticated;
select set_config('request.jwt.claim.sub', :'admin_user_id', true);
select set_config('request.jwt.claims', '{"sub":"' || :'admin_user_id' || '","app_metadata":{"site_role":"administrador"}}', true);
select public.rbac_criar_papel(
  'custom:qa-biblioteca-operador', 'Operador QA Biblioteca', 'biblioteca',
  'Papel temporário do teste SQL', array[:'biblioteca_permission_id'::uuid]
)::text as qa_role_id \gset
select set_config('qa.role_id', :'qa_role_id', true);
select set_config('qa.library_permission_id', :'biblioteca_permission_id', true);
select set_config('qa.escalas_permission_id', :'escalas_permission_id', true);
select set_config('qa.system_role_id', :'system_role_id', true);
select set_config('qa.audit_before', (
  select count(*)::text from public.rbac_audit_log where recurso in ('rbac_roles','rbac_user_roles')
), true);
do $$
declare v_denied boolean := false;
begin
  begin
    perform public.rbac_criar_papel(
      'custom:qa-invalid-cross-module', 'Papel QA inválido', 'biblioteca', null,
      array[current_setting('qa.escalas_permission_id')::uuid]
    );
  exception when check_violation then v_denied := true;
  end;
  if not v_denied then raise exception 'papel de Biblioteca aceitou permissão de Escalas'; end if;
end;
$$;
do $$
begin
  if not exists (
    select 1 from public.rbac_roles role
    join public.rbac_role_permissions relation on relation.role_id = role.id
    where role.id = current_setting('qa.role_id')::uuid
      and role.sistema is false and relation.permission_id = current_setting('qa.library_permission_id')::uuid
  ) then raise exception 'o papel personalizado não foi criado com sua permissão'; end if;
end;
$$;

select public.rbac_set_user_role(:'qa_user_id'::uuid, :'qa_role_id'::uuid, true);
do $$
declare v_denied boolean := false;
begin
  begin
    perform public.rbac_atualizar_papel(
      current_setting('qa.role_id')::uuid, 'Operador QA Revisado', 'biblioteca',
      'Papel temporário atualizado', array[current_setting('qa.escalas_permission_id')::uuid]
    );
  exception when check_violation then v_denied := true;
  end;
  if not v_denied then raise exception 'edição permitiu permissão de outro módulo'; end if;
end;
$$;
select public.rbac_atualizar_papel(
  :'qa_role_id'::uuid, 'Operador QA Revisado', 'geef', 'Papel QA multimódulo',
  array[:'escalas_permission_id'::uuid]
);

do $$
declare v_denied boolean := false;
begin
  if (select nome from public.rbac_roles where id = current_setting('qa.role_id')::uuid) <> 'Operador QA Revisado' then
    raise exception 'a edição não atualizou o nome do papel';
  end if;
  if exists (
    select 1 from public.rbac_role_permissions
    where role_id = current_setting('qa.role_id')::uuid
      and permission_id = current_setting('qa.library_permission_id')::uuid
  ) then raise exception 'a edição não substituiu as permissões do papel'; end if;
  if (select modulo from public.rbac_roles where id = current_setting('qa.role_id')::uuid) <> 'geef' then
    raise exception 'papel global com permissões de módulos distintos não foi preservado';
  end if;
  begin
    perform public.rbac_excluir_papel(current_setting('qa.role_id')::uuid);
  exception when check_violation then v_denied := true;
  end;
  if not v_denied then raise exception 'o banco excluiu papel ainda atribuído'; end if;
  if public.rbac_atualizar_papel(current_setting('qa.system_role_id')::uuid, 'Admin alterado', 'geef', null, '{}') then
    raise exception 'a edição alterou papel de sistema';
  end if;
  if public.rbac_excluir_papel(current_setting('qa.system_role_id')::uuid) then
    raise exception 'a exclusão removeu papel de sistema';
  end if;
end;
$$;

select public.rbac_set_user_role(:'qa_user_id'::uuid, :'qa_role_id'::uuid, false);
select public.rbac_excluir_papel(:'qa_role_id'::uuid);
do $$
begin
  if exists (select 1 from public.rbac_roles where id = current_setting('qa.role_id')::uuid) then
    raise exception 'o papel sem atribuições não foi excluído';
  end if;
  if (select count(*) from public.rbac_audit_log where detalhes->>'role_id' = current_setting('qa.role_id')) <> 5 then
    raise exception 'a criação, edição, atribuição, remoção e exclusão não foram auditadas';
  end if;
end;
$$;

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'qa_user_id', true);
select set_config('request.jwt.claims', '{"sub":"' || :'qa_user_id' || '","app_metadata":{"perfil":"leitor"}}', true);
do $$
declare v_denied boolean := false;
begin
  begin
    perform public.rbac_criar_papel('custom:qa-unauthorized', 'Sem acesso', 'biblioteca', null, '{}');
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'usuário sem administração criou papel RBAC'; end if;
end;
$$;

reset role;
rollback;
\echo 'CRUD RBAC de papéis personalizados, proteção de papéis de sistema e auditoria aprovados; dados revertidos.'
