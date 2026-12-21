begin;

create or replace function public.get_my_system_permissions()
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, public, auth
as $$
  select coalesce(
    jsonb_object_agg(permission.permission_key, public.has_system_permission(permission.permission_key)),
    '{}'::jsonb
  )
  from public.rbac_permissions permission;
$$;

revoke all on function public.get_my_system_permissions() from public, anon;
grant execute on function public.get_my_system_permissions() to authenticated;

commit;
