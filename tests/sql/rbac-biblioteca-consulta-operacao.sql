\set ON_ERROR_STOP on
begin;

select id::text as admin_id from auth.users where email = 'fixture-admin@geef.local' \gset
select id::text as reader_id from auth.users where email = 'fixture-leitura@geef.local' \gset
select id::text as librarian_id from auth.users where email = 'fixture-biblioteca@geef.local' \gset
select id::text as read_permission_id from public.rbac_permissions where permission_key = 'pode_biblioteca_consultar' \gset
select id::text as operate_permission_id from public.rbac_permissions where permission_key = 'pode_biblioteca_operar' \gset
select gen_random_uuid()::text as qa_storage_object_id \gset
select 'qa-rbac/' || replace(gen_random_uuid()::text, '-', '') || '.pdf' as qa_storage_object_path \gset
select 'qa-rbac/write-' || replace(gen_random_uuid()::text, '-', '') || '.pdf' as qa_storage_write_path \gset
insert into public.biblioteca_inventarios (titulo, iniciado_por)
values ('Inventário sintético RBAC', :'admin_id'::uuid)
returning id::text as inventory_id \gset
insert into storage.objects (id, bucket_id, name, metadata)
values (:'qa_storage_object_id'::uuid, 'biblioteca-digital', :'qa_storage_object_path', '{"size":128,"mimetype":"application/pdf"}'::jsonb);

set local role authenticated;
select set_config('request.jwt.claim.sub', :'admin_id', true);
select set_config('request.jwt.claims', '{"sub":"' || :'admin_id' || '","app_metadata":{"site_role":"administrador"}}', true);
select set_config('qa.inventory_id', :'inventory_id', true);
select set_config('qa.storage_object_path', :'qa_storage_object_path', true);
select set_config('qa.storage_write_path', :'qa_storage_write_path', true);
select public.rbac_criar_papel(
  'custom:qa-biblioteca-consulta', 'QA consulta Biblioteca', 'biblioteca', null,
  array[:'read_permission_id'::uuid]
)::text as reader_role_id \gset
select public.rbac_criar_papel(
  'custom:qa-biblioteca-operacao', 'QA operação Biblioteca', 'biblioteca', null,
  array[:'operate_permission_id'::uuid]
)::text as operator_role_id \gset
select public.rbac_set_user_role(:'reader_id'::uuid, :'reader_role_id'::uuid, true);
select public.rbac_set_user_role(:'librarian_id'::uuid, :'operator_role_id'::uuid, true);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'reader_id', true);
select set_config('request.jwt.claims', '{"sub":"' || :'reader_id' || '","app_metadata":{"perfil":"leitor"}}', true);
do $$
begin
  if not public.has_system_permission('pode_biblioteca_consultar') then
    raise exception 'papel de consulta não abriu leitura da Biblioteca';
  end if;
  if public.has_system_permission('pode_biblioteca_operar')
    or public.has_system_permission('pode_biblioteca') then
    raise exception 'papel de consulta abriu escrita da Biblioteca';
  end if;
  if public.get_my_system_permissions()->>'pode_biblioteca_consultar' <> 'true'
    or public.get_my_system_permissions()->>'pode_biblioteca_operar' <> 'false' then
    raise exception 'mapa de permissões efetivas não refletiu o papel de consulta';
  end if;
  if (select count(*) from public.biblioteca_inventarios where id = current_setting('qa.inventory_id')::uuid) <> 1 then
    raise exception 'RLS não permitiu leitura do inventário ao papel de consulta';
  end if;
  if exists (select 1 from storage.objects where bucket_id = 'biblioteca-digital' and name = current_setting('qa.storage_object_path')) then
    raise exception 'papel de consulta leu arquivo privado diretamente no Storage';
  end if;
  begin
    insert into storage.objects (bucket_id, name, metadata)
    values ('biblioteca-digital', current_setting('qa.storage_write_path'), '{"size":64,"mimetype":"application/pdf"}'::jsonb);
    raise exception 'papel de consulta gravou diretamente no Storage';
  exception when insufficient_privilege then null;
  end;
  if not public.can_access_library_module('biblioteca') then
    raise exception 'RLS de aquisição não reconheceu a permissão de consulta';
  end if;
  begin
    perform public.biblioteca_inventario_iniciar('Inventário sem permissão de operação', null);
    raise exception 'papel de consulta iniciou inventário';
  exception when insufficient_privilege then null;
  end;
end;
$$;

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'librarian_id', true);
select set_config('request.jwt.claims', '{"sub":"' || :'librarian_id' || '","app_metadata":{"perfil":"bibliotecario"}}', true);
do $$
begin
  if not public.has_system_permission('pode_biblioteca_consultar')
    or not public.has_system_permission('pode_biblioteca_operar')
    or not public.has_system_permission('pode_biblioteca') then
    raise exception 'papel de operação ou perfil bibliotecário legado perdeu acesso';
  end if;
  if public.get_my_system_permissions()->>'pode_biblioteca_operar' <> 'true' then
    raise exception 'mapa de permissões efetivas não refletiu operação da Biblioteca';
  end if;
  if not exists (select 1 from storage.objects where bucket_id = 'biblioteca-digital' and name = current_setting('qa.storage_object_path')) then
    raise exception 'papel de operação perdeu leitura necessária ao Storage';
  end if;
  insert into storage.objects (bucket_id, name, metadata)
  values ('biblioteca-digital', current_setting('qa.storage_write_path'), '{"size":64,"mimetype":"application/pdf"}'::jsonb);
  update storage.objects set metadata = '{"size":65,"mimetype":"application/pdf"}'::jsonb
  where bucket_id = 'biblioteca-digital' and name = current_setting('qa.storage_write_path');
end;
$$;

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'admin_id', true);
select set_config('request.jwt.claims', '{"sub":"' || :'admin_id' || '","app_metadata":{"site_role":"administrador"}}', true);
select public.rbac_set_permission_override(:'librarian_id'::uuid, :'operate_permission_id'::uuid, false);
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'librarian_id', true);
select set_config('request.jwt.claims', '{"sub":"' || :'librarian_id' || '","app_metadata":{"perfil":"bibliotecario"}}', true);
do $$
begin
  if public.has_system_permission('pode_biblioteca_operar')
    or public.has_system_permission('pode_biblioteca') then
    raise exception 'negação explícita de operação não prevaleceu';
  end if;
end;
$$;

reset role;
rollback;
\echo 'RBAC de consulta, operação, compatibilidade legada e negação explícita aprovados; dados revertidos.'
