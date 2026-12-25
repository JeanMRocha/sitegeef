begin;

create or replace function public.has_system_permission(p_permission text)
returns boolean language sql stable security definer
set search_path = pg_catalog, public, auth
as $$
  select coalesce(auth.jwt()->'app_metadata'->>'site_role' = 'administrador', false)
    or exists (select 1 from public.usuarios_sistema where id = auth.uid() and perfil = 'administrador')
    or coalesce((
      select override.permitido
      from public.rbac_permission_overrides override
      join public.rbac_permissions permissao on permissao.id = override.permission_id
      where override.user_id = auth.uid() and permissao.permission_key = p_permission
    ),
      exists (select 1 from public.usuarios_sistema usuario where usuario.id = auth.uid() and to_jsonb(usuario)->>p_permission = 'true')
      or coalesce((auth.jwt()->'app_metadata'->>p_permission)::boolean, false)
      or exists (
        select 1 from public.rbac_user_roles atribuicao
        join public.rbac_role_permissions papel_permissao on papel_permissao.role_id = atribuicao.role_id
        join public.rbac_permissions permissao on permissao.id = papel_permissao.permission_id
        join public.rbac_roles papel on papel.id = atribuicao.role_id and papel.ativo
        where atribuicao.user_id = auth.uid() and permissao.permission_key = p_permission
      ));
$$;
revoke all on function public.has_system_permission(text) from public, anon;
grant execute on function public.has_system_permission(text) to authenticated;
grant select on public.rbac_permission_overrides to authenticated;

create or replace function public.rbac_clear_permission_override(p_user_id uuid, p_permission_id uuid)
returns boolean language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if not public.can_manage_rbac() then
    raise insufficient_privilege using message = 'Somente administradores podem alterar permissões.';
  end if;
  delete from public.rbac_permission_overrides where user_id = p_user_id and permission_id = p_permission_id;
  if not found then return false; end if;
  insert into public.rbac_audit_log (ator_id, alvo_usuario_id, acao, recurso, detalhes)
  values (auth.uid(), p_user_id, 'limpar_override', 'rbac_permission_overrides', jsonb_build_object('permission_id', p_permission_id));
  return true;
end;
$$;
revoke all on function public.rbac_clear_permission_override(uuid, uuid) from public, anon;
grant execute on function public.rbac_clear_permission_override(uuid, uuid) to authenticated;

commit;
