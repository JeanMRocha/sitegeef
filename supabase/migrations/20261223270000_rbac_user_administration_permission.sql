begin;

insert into public.rbac_permissions (permission_key, nome, modulo)
values ('pode_administrar_usuarios', 'Administrar usuários e permissões', 'usuarios')
on conflict (permission_key) do update
set nome = excluded.nome, modulo = excluded.modulo;

insert into public.rbac_role_permissions (role_id, permission_id)
select role.id, permission.id
from public.rbac_roles role
cross join public.rbac_permissions permission
where role.role_key = 'perfil:administrador'
  and permission.permission_key = 'pode_administrar_usuarios'
on conflict do nothing;

create or replace function public.can_manage_rbac()
returns boolean language sql stable security definer
set search_path = pg_catalog, public, auth
as $$
  select public.has_system_permission('pode_administrar_usuarios');
$$;
revoke all on function public.can_manage_rbac() from public, anon;
grant execute on function public.can_manage_rbac() to authenticated;

commit;
