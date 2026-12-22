begin;

create or replace function public.rbac_criar_papel(
  p_role_key text,
  p_nome text,
  p_modulo text,
  p_descricao text,
  p_permission_ids uuid[] default '{}'
)
returns uuid language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_role_id uuid;
  v_permission_ids uuid[] := coalesce(p_permission_ids, '{}'::uuid[]);
begin
  if not public.can_manage_rbac() then
    raise insufficient_privilege using message = 'Somente administradores podem criar papéis.';
  end if;
  if p_role_key !~ '^custom:[a-z0-9][a-z0-9-]{1,71}$'
    or length(p_nome) not between 2 and 120
    or p_modulo !~ '^[a-z][a-z0-9_-]{0,63}$'
    or length(coalesce(p_descricao, '')) > 500 then
    raise check_violation using message = 'Dados do papel personalizado inválidos.';
  end if;
  if exists (select 1 from unnest(v_permission_ids) item(id) where item.id is null)
    or cardinality(v_permission_ids) <> (select count(distinct item.id) from unnest(v_permission_ids) item(id))
    or cardinality(v_permission_ids) <> (select count(*) from public.rbac_permissions where id = any(v_permission_ids)) then
    raise check_violation using message = 'A lista de permissões contém IDs inválidos ou repetidos.';
  end if;

  insert into public.rbac_roles (role_key, nome, modulo, descricao, sistema, ativo)
  values (p_role_key, trim(p_nome), p_modulo, nullif(trim(coalesce(p_descricao, '')), ''), false, true)
  returning id into v_role_id;
  insert into public.rbac_role_permissions (role_id, permission_id)
  select v_role_id, item.id from unnest(v_permission_ids) item(id);
  insert into public.rbac_audit_log (ator_id, acao, recurso, detalhes)
  values (auth.uid(), 'criar_papel', 'rbac_roles', jsonb_build_object(
    'role_id', v_role_id, 'role_key', p_role_key, 'nome', trim(p_nome),
    'modulo', p_modulo, 'permission_ids', v_permission_ids
  ));
  return v_role_id;
end;
$$;
revoke all on function public.rbac_criar_papel(text, text, text, text, uuid[]) from public, anon;
grant execute on function public.rbac_criar_papel(text, text, text, text, uuid[]) to authenticated;

create or replace function public.rbac_atualizar_papel(
  p_role_id uuid,
  p_nome text,
  p_modulo text,
  p_descricao text,
  p_permission_ids uuid[] default '{}'
)
returns boolean language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_role public.rbac_roles%rowtype;
  v_permission_ids uuid[] := coalesce(p_permission_ids, '{}'::uuid[]);
begin
  if not public.can_manage_rbac() then
    raise insufficient_privilege using message = 'Somente administradores podem editar papéis.';
  end if;
  select * into v_role from public.rbac_roles where id = p_role_id for update;
  if not found or v_role.sistema then return false; end if;
  if length(p_nome) not between 2 and 120
    or p_modulo !~ '^[a-z][a-z0-9_-]{0,63}$'
    or length(coalesce(p_descricao, '')) > 500 then
    raise check_violation using message = 'Dados do papel personalizado inválidos.';
  end if;
  if exists (select 1 from unnest(v_permission_ids) item(id) where item.id is null)
    or cardinality(v_permission_ids) <> (select count(distinct item.id) from unnest(v_permission_ids) item(id))
    or cardinality(v_permission_ids) <> (select count(*) from public.rbac_permissions where id = any(v_permission_ids)) then
    raise check_violation using message = 'A lista de permissões contém IDs inválidos ou repetidos.';
  end if;

  update public.rbac_roles
  set nome = trim(p_nome), modulo = p_modulo,
      descricao = nullif(trim(coalesce(p_descricao, '')), '')
  where id = p_role_id;
  delete from public.rbac_role_permissions where role_id = p_role_id;
  insert into public.rbac_role_permissions (role_id, permission_id)
  select p_role_id, item.id from unnest(v_permission_ids) item(id);
  insert into public.rbac_audit_log (ator_id, acao, recurso, detalhes)
  values (auth.uid(), 'atualizar_papel', 'rbac_roles', jsonb_build_object(
    'role_id', p_role_id, 'role_key', v_role.role_key, 'nome_anterior', v_role.nome,
    'nome_novo', trim(p_nome), 'modulo_novo', p_modulo,
    'permission_ids_novos', v_permission_ids
  ));
  return true;
end;
$$;
revoke all on function public.rbac_atualizar_papel(uuid, text, text, text, uuid[]) from public, anon;
grant execute on function public.rbac_atualizar_papel(uuid, text, text, text, uuid[]) to authenticated;

create or replace function public.rbac_excluir_papel(p_role_id uuid)
returns boolean language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_role public.rbac_roles%rowtype;
begin
  if not public.can_manage_rbac() then
    raise insufficient_privilege using message = 'Somente administradores podem excluir papéis.';
  end if;
  select * into v_role from public.rbac_roles where id = p_role_id for update;
  if not found or v_role.sistema then return false; end if;
  if exists (select 1 from public.rbac_user_roles where role_id = p_role_id) then
    raise check_violation using message = 'Remova o papel dos usuários antes de excluí-lo.';
  end if;
  delete from public.rbac_roles where id = p_role_id;
  insert into public.rbac_audit_log (ator_id, acao, recurso, detalhes)
  values (auth.uid(), 'excluir_papel', 'rbac_roles', jsonb_build_object(
    'role_id', v_role.id, 'role_key', v_role.role_key, 'nome', v_role.nome
  ));
  return true;
end;
$$;
revoke all on function public.rbac_excluir_papel(uuid) from public, anon;
grant execute on function public.rbac_excluir_papel(uuid) to authenticated;

commit;
