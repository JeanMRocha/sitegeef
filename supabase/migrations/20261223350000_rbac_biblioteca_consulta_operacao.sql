begin;

insert into public.rbac_permissions (permission_key, nome, modulo)
values
  ('pode_biblioteca_consultar', 'Consultar Biblioteca', 'biblioteca'),
  ('pode_biblioteca_operar', 'Operar Biblioteca', 'biblioteca')
on conflict (permission_key) do update
set nome = excluded.nome, modulo = excluded.modulo;

create or replace function public.has_system_permission(p_permission text)
returns boolean
language plpgsql
stable
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_override boolean;
  v_legacy_override boolean;
  v_granular boolean;
begin
  if p_permission in ('pode_biblioteca_consultar', 'pode_biblioteca_operar') then
    select permission_override.permitido into v_override
    from public.rbac_permission_overrides permission_override
    join public.rbac_permissions permission on permission.id = permission_override.permission_id
    where permission_override.user_id = auth.uid()
      and permission.permission_key = p_permission;
    if found then return v_override; end if;

    select permission_override.permitido into v_legacy_override
    from public.rbac_permission_overrides permission_override
    join public.rbac_permissions permission on permission.id = permission_override.permission_id
    where permission_override.user_id = auth.uid()
      and permission.permission_key = 'pode_biblioteca';
    if found then return v_legacy_override; end if;

    if coalesce(auth.jwt()->'app_metadata'->>'site_role' = 'administrador', false)
      or exists (
        select 1 from public.usuarios_sistema usuario
        where usuario.id = auth.uid()
          and (usuario.perfil = 'administrador' or to_jsonb(usuario)->>'pode_biblioteca' = 'true')
      )
      or coalesce((auth.jwt()->'app_metadata'->>'pode_biblioteca')::boolean, false)
      or exists (
        select 1
        from public.rbac_user_roles assignment
        join public.rbac_role_permissions role_permission on role_permission.role_id = assignment.role_id
        join public.rbac_permissions permission on permission.id = role_permission.permission_id
        join public.rbac_roles role on role.id = assignment.role_id and role.ativo
        where assignment.user_id = auth.uid() and permission.permission_key = 'pode_biblioteca'
      ) then return true; end if;

    select coalesce((auth.jwt()->'app_metadata'->>p_permission)::boolean, false)
      or exists (
        select 1 from public.usuarios_sistema usuario
        where usuario.id = auth.uid() and to_jsonb(usuario)->>p_permission = 'true'
      ) or exists (
      select 1
      from public.rbac_user_roles assignment
      join public.rbac_role_permissions role_permission on role_permission.role_id = assignment.role_id
      join public.rbac_permissions permission on permission.id = role_permission.permission_id
      join public.rbac_roles role on role.id = assignment.role_id and role.ativo
      where assignment.user_id = auth.uid()
        and permission.permission_key in (
          case when p_permission = 'pode_biblioteca_consultar' then 'pode_biblioteca_consultar' end,
          'pode_biblioteca_operar'
        )
    ) into v_granular;
    return coalesce(v_granular, false);
  end if;

  if p_permission = 'pode_biblioteca' then
    select permission_override.permitido into v_override
    from public.rbac_permission_overrides permission_override
    join public.rbac_permissions permission on permission.id = permission_override.permission_id
    where permission_override.user_id = auth.uid()
      and permission.permission_key = 'pode_biblioteca_operar';
    if found then return v_override; end if;
  end if;

  return coalesce((
      select permission_override.permitido
      from public.rbac_permission_overrides permission_override
      join public.rbac_permissions permission on permission.id = permission_override.permission_id
      where permission_override.user_id = auth.uid() and permission.permission_key = p_permission
    ),
    coalesce(auth.jwt()->'app_metadata'->>'site_role' = 'administrador', false)
    or exists (
      select 1 from public.usuarios_sistema usuario
      where usuario.id = auth.uid()
        and (usuario.perfil = 'administrador' or to_jsonb(usuario)->>p_permission = 'true'
          or (p_permission = 'pode_biblioteca' and to_jsonb(usuario)->>'pode_biblioteca_operar' = 'true'))
    )
    or coalesce((auth.jwt()->'app_metadata'->>p_permission)::boolean, false)
    or (p_permission = 'pode_biblioteca' and coalesce((auth.jwt()->'app_metadata'->>'pode_biblioteca_operar')::boolean, false))
    or exists (
      select 1
      from public.rbac_user_roles assignment
      join public.rbac_role_permissions role_permission on role_permission.role_id = assignment.role_id
      join public.rbac_permissions permission on permission.id = role_permission.permission_id
      join public.rbac_roles role on role.id = assignment.role_id and role.ativo
      where assignment.user_id = auth.uid() and permission.permission_key = p_permission
    )
    or (p_permission = 'pode_biblioteca' and exists (
      select 1
      from public.rbac_user_roles assignment
      join public.rbac_role_permissions role_permission on role_permission.role_id = assignment.role_id
      join public.rbac_permissions permission on permission.id = role_permission.permission_id
      join public.rbac_roles role on role.id = assignment.role_id and role.ativo
      where assignment.user_id = auth.uid() and permission.permission_key = 'pode_biblioteca_operar'
    )));
end;
$$;

revoke all on function public.has_system_permission(text) from public, anon;
grant execute on function public.has_system_permission(text) to authenticated;

create or replace function public.can_access_library_module(module_name text)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, auth
as $$
  select (module_name = 'biblioteca' and (
      public.has_system_permission('pode_biblioteca_consultar')
      or public.has_system_permission('pode_biblioteca_operar')
    ))
    or (module_name = 'livraria' and public.has_system_permission('pode_livraria'));
$$;
revoke all on function public.can_access_library_module(text) from public, anon;
grant execute on function public.can_access_library_module(text) to authenticated;

drop policy if exists biblioteca_inventarios_staff_select on public.biblioteca_inventarios;
create policy biblioteca_inventarios_staff_select on public.biblioteca_inventarios
  for select to authenticated using (public.has_system_permission('pode_biblioteca_consultar'));
drop policy if exists biblioteca_inventario_itens_staff_select on public.biblioteca_inventario_itens;
create policy biblioteca_inventario_itens_staff_select on public.biblioteca_inventario_itens
  for select to authenticated using (public.has_system_permission('pode_biblioteca_consultar'));

drop policy if exists biblioteca_assinaturas_seriados_staff_select on public.biblioteca_assinaturas_seriados;
create policy biblioteca_assinaturas_seriados_staff_select on public.biblioteca_assinaturas_seriados
  for select to authenticated using (public.has_system_permission('pode_biblioteca_consultar'));
drop policy if exists biblioteca_fasciculos_seriados_staff_select on public.biblioteca_fasciculos_seriados;
create policy biblioteca_fasciculos_seriados_staff_select on public.biblioteca_fasciculos_seriados
  for select to authenticated using (public.has_system_permission('pode_biblioteca_consultar'));
drop policy if exists biblioteca_seriado_eventos_staff_select on public.biblioteca_seriado_eventos;
create policy biblioteca_seriado_eventos_staff_select on public.biblioteca_seriado_eventos
  for select to authenticated using (public.has_system_permission('pode_biblioteca_consultar'));

create or replace function public.biblioteca_seriado_relatorio()
returns table (
  assinatura_id uuid, titulo text, fornecedor text, ativa boolean,
  previstos bigint, atrasados bigint, recebidos bigint, cancelados bigint,
  ultimo_recebimento timestamptz
)
language sql stable security definer
set search_path = pg_catalog, public, auth
as $$
  select assinatura.id, livro.titulo, assinatura.fornecedor, assinatura.ativo,
    count(fasciculo.id) filter (where fasciculo.situacao = 'previsto'),
    count(fasciculo.id) filter (where fasciculo.situacao = 'previsto' and fasciculo.previsto_para < current_date),
    count(fasciculo.id) filter (where fasciculo.situacao = 'recebido'),
    count(fasciculo.id) filter (where fasciculo.situacao = 'cancelado'),
    max(fasciculo.recebido_em)
  from public.biblioteca_assinaturas_seriados assinatura
  join public.catalogo_livros livro on livro.id = assinatura.livro_id
  left join public.biblioteca_fasciculos_seriados fasciculo on fasciculo.assinatura_id = assinatura.id
  where public.has_system_permission('pode_biblioteca_consultar')
  group by assinatura.id, livro.titulo, assinatura.fornecedor, assinatura.ativo
  order by assinatura.ativo desc, livro.titulo;
$$;

create or replace function public.biblioteca_seriado_desempenho_fornecedor(
  p_data_inicio date default null, p_data_fim date default null
)
returns table (
  fornecedor text, assinaturas bigint, fasciculos_esperados bigint,
  recebidos bigint, pendentes bigint, atrasados bigint,
  taxa_recebimento numeric, atraso_medio_dias numeric, atraso_mediano_dias numeric
)
language sql stable security definer
set search_path = pg_catalog, public, auth
as $$
  select coalesce(nullif(btrim(assinatura.fornecedor), ''), 'Sem fornecedor'),
    count(distinct assinatura.id), count(fasciculo.id) filter (where fasciculo.situacao in ('previsto','recebido')),
    count(fasciculo.id) filter (where fasciculo.situacao = 'recebido'),
    count(fasciculo.id) filter (where fasciculo.situacao = 'previsto'),
    count(fasciculo.id) filter (where fasciculo.situacao = 'previsto' and fasciculo.previsto_para < current_date),
    case when count(fasciculo.id) filter (where fasciculo.situacao in ('previsto','recebido')) = 0 then 0::numeric else
      round(100.0 * count(fasciculo.id) filter (where fasciculo.situacao = 'recebido') /
        (count(fasciculo.id) filter (where fasciculo.situacao in ('previsto','recebido'))), 1) end,
    round(avg(greatest(0, fasciculo.recebido_em::date - fasciculo.previsto_para)) filter (where fasciculo.situacao = 'recebido'), 1),
    round((percentile_cont(0.5) within group (order by greatest(0, fasciculo.recebido_em::date - fasciculo.previsto_para))
      filter (where fasciculo.situacao = 'recebido'))::numeric, 1)
  from public.biblioteca_assinaturas_seriados assinatura
  left join public.biblioteca_fasciculos_seriados fasciculo on fasciculo.assinatura_id = assinatura.id
    and (p_data_inicio is null or fasciculo.previsto_para >= p_data_inicio)
    and (p_data_fim is null or fasciculo.previsto_para <= p_data_fim)
  where public.has_system_permission('pode_biblioteca_consultar')
  group by coalesce(nullif(btrim(assinatura.fornecedor), ''), 'Sem fornecedor')
  order by 1;
$$;

commit;
