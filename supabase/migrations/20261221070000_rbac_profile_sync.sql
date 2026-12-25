begin;

create or replace function public.rbac_sync_profile_role()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_role_id uuid;
begin
  if tg_op = 'UPDATE' and old.perfil is not distinct from new.perfil then return new; end if;
  insert into public.rbac_roles (role_key, nome, modulo, sistema)
  values ('perfil:' || new.perfil::text, initcap(replace(new.perfil::text, '_', ' ')), 'geef', true)
  on conflict (role_key) do update set ativo = true
  returning id into v_role_id;
  if tg_op = 'UPDATE' then
    delete from public.rbac_user_roles assignment
    using public.rbac_roles role
    where assignment.role_id = role.id and assignment.user_id = new.id and role.role_key like 'perfil:%';
  end if;
  insert into public.rbac_user_roles (user_id, role_id, atribuido_por)
  values (new.id, v_role_id, auth.uid()) on conflict do nothing;
  insert into public.rbac_audit_log (ator_id, alvo_usuario_id, acao, recurso, detalhes)
  values (auth.uid(), new.id, case when tg_op = 'INSERT' then 'sincronizar_perfil' else 'alterar_perfil_legacy' end,
    'usuarios_sistema', jsonb_build_object('perfil', new.perfil::text));
  return new;
end;
$$;

drop trigger if exists usuarios_sistema_rbac_profile_sync on public.usuarios_sistema;
create trigger usuarios_sistema_rbac_profile_sync
  after insert or update of perfil on public.usuarios_sistema
  for each row execute function public.rbac_sync_profile_role();

create or replace function public.admin_update_system_user(p_user_id uuid, p_data jsonb)
returns boolean language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_profile public.perfil_sistema;
begin
  if not public.can_manage_rbac() then
    raise insufficient_privilege using message = 'Somente administradores podem alterar usuários.';
  end if;
  if p_data ? 'perfil' then
    begin
      v_profile := (p_data->>'perfil')::public.perfil_sistema;
    exception when invalid_text_representation then
      raise check_violation using message = 'Perfil de usuário inválido.';
    end;
  end if;
  update public.usuarios_sistema set
    perfil = coalesce(v_profile, perfil),
    pode_escalas = coalesce((p_data->>'pode_escalas')::boolean, pode_escalas),
    pode_biblioteca = coalesce((p_data->>'pode_biblioteca')::boolean, pode_biblioteca),
    pode_livraria = coalesce((p_data->>'pode_livraria')::boolean, pode_livraria),
    pode_financeiro = coalesce((p_data->>'pode_financeiro')::boolean, pode_financeiro),
    pode_pessoas = coalesce((p_data->>'pode_pessoas')::boolean, pode_pessoas),
    pode_publicar = coalesce((p_data->>'pode_publicar')::boolean, pode_publicar),
    pode_mediunidade = coalesce((p_data->>'pode_mediunidade')::boolean, pode_mediunidade),
    pode_atendimento = coalesce((p_data->>'pode_atendimento')::boolean, pode_atendimento),
    pode_apse = coalesce((p_data->>'pode_apse')::boolean, pode_apse)
  where id = p_user_id;
  if not found then return false; end if;
  insert into public.rbac_audit_log (ator_id, alvo_usuario_id, acao, recurso, detalhes)
  values (auth.uid(), p_user_id, 'atualizar_perfil_e_flags', 'usuarios_sistema', p_data);
  return found;
end;
$$;
revoke all on function public.admin_update_system_user(uuid, jsonb) from public, anon;
grant execute on function public.admin_update_system_user(uuid, jsonb) to authenticated;

commit;
