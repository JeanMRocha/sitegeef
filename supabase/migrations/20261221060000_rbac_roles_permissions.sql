begin;

create table public.rbac_roles (
  id uuid primary key default gen_random_uuid(),
  role_key text not null unique,
  nome text not null,
  modulo text not null default 'geef',
  descricao text,
  sistema boolean not null default false,
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);
create table public.rbac_permissions (
  id uuid primary key default gen_random_uuid(),
  permission_key text not null unique,
  nome text not null,
  modulo text not null,
  criado_em timestamptz not null default now()
);
create table public.rbac_role_permissions (
  role_id uuid not null references public.rbac_roles(id) on delete cascade,
  permission_id uuid not null references public.rbac_permissions(id) on delete cascade,
  primary key (role_id, permission_id)
);
create table public.rbac_user_roles (
  user_id uuid not null references auth.users(id) on delete cascade,
  role_id uuid not null references public.rbac_roles(id) on delete cascade,
  atribuido_por uuid references auth.users(id) on delete set null,
  atribuido_em timestamptz not null default now(),
  primary key (user_id, role_id)
);
create table public.rbac_permission_overrides (
  user_id uuid not null references auth.users(id) on delete cascade,
  permission_id uuid not null references public.rbac_permissions(id) on delete cascade,
  permitido boolean not null,
  atribuido_por uuid references auth.users(id) on delete set null,
  atribuido_em timestamptz not null default now(),
  primary key (user_id, permission_id)
);
create table public.rbac_audit_log (
  id uuid primary key default gen_random_uuid(),
  ator_id uuid references auth.users(id) on delete set null,
  alvo_usuario_id uuid references auth.users(id) on delete set null,
  acao text not null,
  recurso text not null,
  detalhes jsonb not null default '{}'::jsonb,
  criado_em timestamptz not null default now()
);

insert into public.rbac_permissions (permission_key, nome, modulo) values
 ('pode_escalas','Gerenciar escalas','escalas'), ('pode_biblioteca','Gerenciar Biblioteca','biblioteca'),
 ('pode_livraria','Gerenciar Livraria','livraria'), ('pode_financeiro','Acessar Financeiro','financeiro'),
 ('pode_pessoas','Gerenciar pessoas','pessoas'), ('pode_publicar','Publicar conteúdo','comunicacao'),
 ('pode_mediunidade','Gerenciar mediunidade','mediunidade'), ('pode_atendimento','Gerenciar atendimento','atendimento'),
 ('pode_apse','Gerenciar APSE','apse');

insert into public.rbac_roles (role_key,nome,modulo,sistema)
select distinct 'perfil:' || perfil::text, initcap(replace(perfil::text,'_',' ')), 'geef', true
from public.usuarios_sistema
on conflict (role_key) do nothing;
insert into public.rbac_role_permissions (role_id, permission_id)
select papel.id, permissao.id
from public.rbac_roles papel
cross join public.rbac_permissions permissao
where papel.role_key = 'perfil:administrador'
   or (papel.role_key = 'perfil:bibliotecario' and permissao.permission_key = 'pode_biblioteca')
   or (papel.role_key = 'perfil:livraria' and permissao.permission_key = 'pode_livraria')
   or (papel.role_key = 'perfil:financeiro' and permissao.permission_key = 'pode_financeiro')
   or (papel.role_key = 'perfil:secretaria' and permissao.permission_key = 'pode_pessoas')
on conflict do nothing;
insert into public.rbac_user_roles (user_id, role_id)
select usuario.id, papel.id
from public.usuarios_sistema usuario
join public.rbac_roles papel on papel.role_key = 'perfil:' || usuario.perfil::text
on conflict do nothing;

create or replace function public.rbac_reconcile_legacy_profiles()
returns void language plpgsql security definer
set search_path = pg_catalog, public
as $$
begin
  insert into public.rbac_permissions (permission_key, nome, modulo) values
   ('pode_escalas','Gerenciar escalas','escalas'), ('pode_biblioteca','Gerenciar Biblioteca','biblioteca'),
   ('pode_livraria','Gerenciar Livraria','livraria'), ('pode_financeiro','Acessar Financeiro','financeiro'),
   ('pode_pessoas','Gerenciar pessoas','pessoas'), ('pode_publicar','Publicar conteúdo','comunicacao'),
   ('pode_mediunidade','Gerenciar mediunidade','mediunidade'), ('pode_atendimento','Gerenciar atendimento','atendimento'),
   ('pode_apse','Gerenciar APSE','apse') on conflict (permission_key) do nothing;
  insert into public.rbac_roles (role_key,nome,modulo,sistema)
  select distinct 'perfil:' || perfil::text, initcap(replace(perfil::text,'_',' ')), 'geef', true
  from public.usuarios_sistema on conflict (role_key) do nothing;
  insert into public.rbac_role_permissions (role_id, permission_id)
  select papel.id, permissao.id from public.rbac_roles papel cross join public.rbac_permissions permissao
  where papel.role_key = 'perfil:administrador'
     or (papel.role_key = 'perfil:bibliotecario' and permissao.permission_key = 'pode_biblioteca')
     or (papel.role_key = 'perfil:livraria' and permissao.permission_key = 'pode_livraria')
     or (papel.role_key = 'perfil:financeiro' and permissao.permission_key = 'pode_financeiro')
     or (papel.role_key = 'perfil:secretaria' and permissao.permission_key = 'pode_pessoas')
  on conflict do nothing;
  insert into public.rbac_user_roles (user_id, role_id)
  select usuario.id, papel.id from public.usuarios_sistema usuario
  join public.rbac_roles papel on papel.role_key = 'perfil:' || usuario.perfil::text
  on conflict do nothing;
end;
$$;
revoke all on function public.rbac_reconcile_legacy_profiles() from public, anon, authenticated;
select public.rbac_reconcile_legacy_profiles();

alter table public.rbac_roles enable row level security;
alter table public.rbac_permissions enable row level security;
alter table public.rbac_role_permissions enable row level security;
alter table public.rbac_user_roles enable row level security;
alter table public.rbac_permission_overrides enable row level security;
alter table public.rbac_audit_log enable row level security;
revoke all on public.rbac_roles, public.rbac_permissions, public.rbac_role_permissions,
  public.rbac_user_roles, public.rbac_permission_overrides from anon, authenticated;

create or replace function public.has_system_permission(p_permission text)
returns boolean
language sql stable security definer
set search_path = pg_catalog, public, auth
as $$
  select coalesce((
      select override.permitido
      from public.rbac_permission_overrides override
      join public.rbac_permissions permissao on permissao.id = override.permission_id
      where override.user_id = auth.uid() and permissao.permission_key = p_permission
    ),
    coalesce(auth.jwt()->'app_metadata'->>'site_role' = 'administrador', false)
    or exists (
      select 1 from public.usuarios_sistema usuario
      where usuario.id = auth.uid()
        and (usuario.perfil = 'administrador' or to_jsonb(usuario)->>p_permission = 'true')
    )
    or coalesce((auth.jwt()->'app_metadata'->>p_permission)::boolean, false)
    or exists (
      select 1
      from public.rbac_user_roles atribuicao
      join public.rbac_role_permissions papel_permissao on papel_permissao.role_id = atribuicao.role_id
      join public.rbac_permissions permissao on permissao.id = papel_permissao.permission_id
      join public.rbac_roles papel on papel.id = atribuicao.role_id and papel.ativo
      where atribuicao.user_id = auth.uid() and permissao.permission_key = p_permission
    ));
$$;
revoke all on function public.has_system_permission(text) from public, anon;
grant execute on function public.has_system_permission(text) to authenticated;

create or replace function public.can_manage_rbac()
returns boolean language sql stable security definer
set search_path = pg_catalog, public, auth
as $$
  select coalesce(auth.jwt()->'app_metadata'->>'site_role' = 'administrador', false)
    or exists (select 1 from public.usuarios_sistema where id = auth.uid() and perfil = 'administrador');
$$;
revoke all on function public.can_manage_rbac() from public, anon;
grant execute on function public.can_manage_rbac() to authenticated;

create policy rbac_roles_read on public.rbac_roles for select to authenticated using (ativo);
create policy rbac_permissions_read on public.rbac_permissions for select to authenticated using (true);
create policy rbac_role_permissions_read on public.rbac_role_permissions for select to authenticated using (true);
create policy rbac_user_roles_read on public.rbac_user_roles for select to authenticated
  using (user_id = auth.uid() or public.can_manage_rbac());
create policy rbac_user_roles_admin on public.rbac_user_roles for all to authenticated
  using (public.can_manage_rbac()) with check (public.can_manage_rbac());
create policy rbac_overrides_admin on public.rbac_permission_overrides for all to authenticated
  using (public.can_manage_rbac()) with check (public.can_manage_rbac());
create policy rbac_audit_admin_read on public.rbac_audit_log for select to authenticated
  using (public.can_manage_rbac());
grant select on public.rbac_roles, public.rbac_permissions, public.rbac_role_permissions, public.rbac_user_roles to authenticated;
grant select on public.rbac_user_roles to authenticated;
grant select on public.rbac_audit_log to authenticated;

create or replace function public.rbac_set_user_role(p_user_id uuid, p_role_id uuid, p_assigned boolean)
returns boolean language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if not public.can_manage_rbac() then
    raise insufficient_privilege using message = 'Somente administradores podem alterar papéis.';
  end if;
  if p_assigned then
    insert into public.rbac_user_roles (user_id, role_id, atribuido_por)
    select p_user_id, papel.id, auth.uid() from public.rbac_roles papel
    where papel.id = p_role_id and papel.ativo
    on conflict (user_id, role_id) do nothing;
    if not found then return false; end if;
  else
    delete from public.rbac_user_roles where user_id = p_user_id and role_id = p_role_id;
    if not found then return false; end if;
  end if;
  insert into public.rbac_audit_log (ator_id, alvo_usuario_id, acao, recurso, detalhes)
  values (auth.uid(), p_user_id, case when p_assigned then 'atribuir_papel' else 'remover_papel' end,
    'rbac_user_roles', jsonb_build_object('role_id', p_role_id));
  return true;
end;
$$;
revoke all on function public.rbac_set_user_role(uuid, uuid, boolean) from public, anon;
grant execute on function public.rbac_set_user_role(uuid, uuid, boolean) to authenticated;

create or replace function public.rbac_set_permission_override(p_user_id uuid, p_permission_id uuid, p_permitido boolean)
returns boolean language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if not public.can_manage_rbac() then
    raise insufficient_privilege using message = 'Somente administradores podem alterar permissões.';
  end if;
  if not exists (select 1 from public.rbac_permissions where id = p_permission_id) then return false; end if;
  insert into public.rbac_permission_overrides (user_id, permission_id, permitido, atribuido_por)
  values (p_user_id, p_permission_id, p_permitido, auth.uid())
  on conflict (user_id, permission_id) do update
    set permitido = excluded.permitido, atribuido_por = excluded.atribuido_por, atribuido_em = now();
  insert into public.rbac_audit_log (ator_id, alvo_usuario_id, acao, recurso, detalhes)
  values (auth.uid(), p_user_id, 'override_permissao', 'rbac_permission_overrides',
    jsonb_build_object('permission_id', p_permission_id, 'permitido', p_permitido));
  return true;
end;
$$;
revoke all on function public.rbac_set_permission_override(uuid, uuid, boolean) from public, anon;
grant execute on function public.rbac_set_permission_override(uuid, uuid, boolean) to authenticated;

create or replace function public.can_access_library_module(module_name text)
returns boolean language sql stable security definer
set search_path = pg_catalog, public, auth
as $$
  select (module_name = 'biblioteca' and public.has_system_permission('pode_biblioteca'))
      or (module_name = 'livraria' and public.has_system_permission('pode_livraria'));
$$;
create or replace function public.can_access_finance_module()
returns boolean language sql stable security definer
set search_path = pg_catalog, public, auth
as $$ select public.has_system_permission('pode_financeiro'); $$;

commit;
