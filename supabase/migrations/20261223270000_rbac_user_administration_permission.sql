begin;

insert into public.rbac_permissions (permission_key, nome, modulo)
values ('pode_administrar_usuarios', 'Administrar usuários e permissões', 'usuarios')
on conflict (permission_key) do update
set nome = excluded.nome, modulo = excluded.modulo;

create or replace function public.rbac_reconcile_legacy_profiles()
returns void language plpgsql security definer
set search_path = pg_catalog, public
as $$
begin
  insert into public.rbac_permissions (permission_key, nome, modulo) values
    ('pode_escalas', 'Gerenciar escalas', 'escalas'),
    ('pode_biblioteca', 'Gerenciar Biblioteca', 'biblioteca'),
    ('pode_livraria', 'Gerenciar Livraria', 'livraria'),
    ('pode_financeiro', 'Acessar Financeiro', 'financeiro'),
    ('pode_pessoas', 'Gerenciar pessoas', 'pessoas'),
    ('pode_publicar', 'Publicar conteúdo', 'comunicacao'),
    ('pode_mediunidade', 'Gerenciar mediunidade', 'mediunidade'),
    ('pode_atendimento', 'Gerenciar atendimento', 'atendimento'),
    ('pode_apse', 'Gerenciar APSE', 'apse'),
    ('pode_administrar_usuarios', 'Administrar usuários e permissões', 'usuarios')
  on conflict (permission_key) do nothing;

  insert into public.rbac_roles (role_key, nome, modulo, sistema)
  select distinct 'perfil:' || perfil::text, initcap(replace(perfil::text, '_', ' ')), 'geef', true
  from public.usuarios_sistema
  on conflict (role_key) do nothing;

  insert into public.rbac_role_permissions (role_id, permission_id)
  select role.id, permission.id
  from public.rbac_roles role
  cross join public.rbac_permissions permission
  where role.role_key = 'perfil:administrador'
    or (role.role_key = 'perfil:bibliotecario' and permission.permission_key = 'pode_biblioteca')
    or (role.role_key = 'perfil:livraria' and permission.permission_key = 'pode_livraria')
    or (role.role_key = 'perfil:financeiro' and permission.permission_key = 'pode_financeiro')
    or (role.role_key = 'perfil:secretaria' and permission.permission_key = 'pode_pessoas')
  on conflict do nothing;

  insert into public.rbac_user_roles (user_id, role_id)
  select usuario.id, role.id
  from public.usuarios_sistema usuario
  join public.rbac_roles role on role.role_key = 'perfil:' || usuario.perfil::text
  on conflict do nothing;
end;
$$;
revoke all on function public.rbac_reconcile_legacy_profiles() from public, anon, authenticated;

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
