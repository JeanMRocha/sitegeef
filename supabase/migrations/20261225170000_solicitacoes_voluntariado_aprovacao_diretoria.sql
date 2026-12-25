begin;

create table if not exists public.solicitacoes_voluntariado (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (char_length(btrim(nome)) between 3 and 160),
  email text not null check (char_length(btrim(email)) between 5 and 200),
  departamento_id uuid references public.departamentos(id) on delete set null,
  disponibilidade text check (disponibilidade is null or char_length(disponibilidade) <= 500),
  funcao_ids uuid[] not null default '{}'::uuid[],
  aceite_lgpd boolean not null default false check (aceite_lgpd is true),
  status text not null default 'pendente' check (status in ('pendente', 'aprovada', 'recusada')),
  observacao_diretoria text check (observacao_diretoria is null or char_length(observacao_diretoria) <= 1000),
  analisado_por uuid references auth.users(id) on delete set null,
  analisado_em timestamptz,
  pessoa_id uuid references public.pessoas(id) on delete set null,
  criado_em timestamptz not null default now()
);

create index if not exists solicitacoes_voluntariado_status_idx
  on public.solicitacoes_voluntariado (status, criado_em desc);

alter table public.solicitacoes_voluntariado enable row level security;
revoke all on public.solicitacoes_voluntariado from anon, authenticated;
grant select on public.solicitacoes_voluntariado to authenticated;

drop policy if exists solicitacoes_voluntariado_diretoria_select on public.solicitacoes_voluntariado;
create policy solicitacoes_voluntariado_diretoria_select
  on public.solicitacoes_voluntariado for select to authenticated
  using (
    public.has_system_permission('pode_gerenciar_tarefas')
    or public.has_system_permission('pode_administrar_usuarios')
  );

-- Envio público APENAS de manifestação de interesse (NUNCA cria conta auth nem atribui perfil tarefeiro)
create or replace function public.registrar_solicitacao_voluntariado(
  p_nome text,
  p_email text,
  p_departamento_id uuid default null,
  p_disponibilidade text default null,
  p_funcao_ids uuid[] default '{}'::uuid[],
  p_aceite_lgpd boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_id uuid;
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_nome text := btrim(coalesce(p_nome, ''));
begin
  if char_length(v_nome) < 3 then
    raise check_violation using message = 'Informe seu nome completo (mínimo 3 caracteres).';
  end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise check_violation using message = 'Informe um e-mail válido.';
  end if;
  if coalesce(p_aceite_lgpd, false) is not true then
    raise check_violation using message = 'Marque a ciência da LGPD e das normas de voluntariado.';
  end if;
  if p_departamento_id is not null and not exists (
    select 1 from public.departamentos where id = p_departamento_id and ativo is true
  ) then
    raise check_violation using message = 'Departamento selecionado não está disponível.';
  end if;

  insert into public.solicitacoes_voluntariado (
    nome, email, departamento_id, disponibilidade, funcao_ids, aceite_lgpd, status
  ) values (
    v_nome, v_email, p_departamento_id, nullif(btrim(p_disponibilidade), ''),
    coalesce(p_funcao_ids, '{}'::uuid[]), true, 'pendente'
  ) returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.registrar_solicitacao_voluntariado(text, text, uuid, text, uuid[], boolean) from public;
grant execute on function public.registrar_solicitacao_voluntariado(text, text, uuid, text, uuid[], boolean) to anon, authenticated;

-- Aprovação exclusiva da Presidência / Diretoria / Admin
create or replace function public.diretoria_aprovar_solicitacao_voluntariado(
  p_solicitacao_id uuid,
  p_observacao text default null
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_sol public.solicitacoes_voluntariado%rowtype;
  v_allowlist_id uuid;
  v_pessoa_id uuid;
  v_funcao_id uuid;
  v_user_id uuid;
  v_tarefeiro_role_id uuid;
begin
  if auth.uid() is null or not (
    public.has_system_permission('pode_gerenciar_tarefas')
    or public.has_system_permission('pode_administrar_usuarios')
  ) then
    raise insufficient_privilege using message = 'Apenas Presidente, Diretoria autorizada ou Administrador pode aprovar tarefeiros.';
  end if;

  select * into v_sol
    from public.solicitacoes_voluntariado
    where id = p_solicitacao_id
    for update;
  if not found then
    raise check_violation using message = 'Solicitação não encontrada.';
  end if;
  if v_sol.status = 'aprovada' and v_sol.pessoa_id is not null then
    return v_sol.pessoa_id;
  end if;
  if v_sol.status <> 'pendente' then
    raise check_violation using message = 'Somente solicitações pendentes podem ser aprovadas.';
  end if;

  select id into v_allowlist_id
    from public.pessoas_allowlist
    where lower(btrim(email)) = lower(v_sol.email)
    limit 1;
  if v_allowlist_id is null then
    insert into public.pessoas_allowlist (nome, email, ativo)
    values (v_sol.nome, v_sol.email, true)
    returning id into v_allowlist_id;
  else
    update public.pessoas_allowlist set ativo = true where id = v_allowlist_id;
  end if;

  select id into v_pessoa_id
    from public.pessoas
    where lower(email) = lower(v_sol.email)
    limit 1;
  if v_pessoa_id is null then
    insert into public.pessoas (nome, email, status, allowlist_id, observacoes)
    values (
      v_sol.nome,
      v_sol.email,
      'ativo',
      v_allowlist_id,
      case when v_sol.disponibilidade is not null then 'Disponibilidade: ' || v_sol.disponibilidade else null end
    ) returning id into v_pessoa_id;
  end if;

  insert into public.pessoa_vinculos (pessoa_id, vinculo, desde)
  values (v_pessoa_id, 'tarefeiro', current_date)
  on conflict (pessoa_id, vinculo) do nothing;

  insert into public.consentimentos_lgpd (
    pessoa_id, finalidade, base_legal, canal_autorizado, status, data_consentimento
  ) values (
    v_pessoa_id, 'solicitacao_voluntariado_aprovada', 'consentimento', 'site', 'ativo', now()
  );

  foreach v_funcao_id in array coalesce(v_sol.funcao_ids, '{}'::uuid[])
  loop
    if exists (select 1 from public.funcoes where id = v_funcao_id) then
      insert into public.tarefeiro_funcoes (pessoa_id, funcao_id, habilitado, observacao)
      values (v_pessoa_id, v_funcao_id, false, 'Interesse aprovado pela Diretoria (aguardando habilitação técnica)')
      on conflict (pessoa_id, funcao_id) do nothing;
    end if;
  end loop;

  if v_sol.departamento_id is not null then
    insert into public.departamento_membros (departamento_id, pessoa_id, cargo, desde)
    values (v_sol.departamento_id, v_pessoa_id, 'Tarefeiro', current_date)
    on conflict (departamento_id, pessoa_id) do nothing;
  end if;

  -- Se já existir conta Auth/usuarios_sistema para esse e-mail, atribui papel RBAC tarefeiro sem rebaixar admins/diretoria
  select id into v_user_id from auth.users where lower(email) = lower(v_sol.email) limit 1;
  if v_user_id is not null then
    update public.usuarios_sistema
      set pessoa_id = coalesce(pessoa_id, v_pessoa_id),
          perfil = case when perfil in ('administrador', 'diretoria') then perfil else 'tarefeiro' end
      where id = v_user_id;

    select id into v_tarefeiro_role_id from public.rbac_roles where role_key = 'perfil:tarefeiro';
    if v_tarefeiro_role_id is not null then
      insert into public.rbac_user_roles (user_id, role_id, atribuido_por)
      values (v_user_id, v_tarefeiro_role_id, auth.uid())
      on conflict (user_id, role_id) do nothing;
    end if;
  end if;

  update public.solicitacoes_voluntariado
    set status = 'aprovada',
        observacao_diretoria = nullif(btrim(p_observacao), ''),
        analisado_por = auth.uid(),
        analisado_em = now(),
        pessoa_id = v_pessoa_id
    where id = v_sol.id;

  return v_pessoa_id;
end;
$$;
revoke all on function public.diretoria_aprovar_solicitacao_voluntariado(uuid, text) from public, anon;
grant execute on function public.diretoria_aprovar_solicitacao_voluntariado(uuid, text) to authenticated;

create or replace function public.diretoria_recusar_solicitacao_voluntariado(
  p_solicitacao_id uuid,
  p_observacao text default null
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if auth.uid() is null or not (
    public.has_system_permission('pode_gerenciar_tarefas')
    or public.has_system_permission('pode_administrar_usuarios')
  ) then
    raise insufficient_privilege using message = 'Apenas Presidente, Diretoria autorizada ou Administrador pode analisar solicitações.';
  end if;

  update public.solicitacoes_voluntariado
    set status = 'recusada',
        observacao_diretoria = nullif(btrim(p_observacao), ''),
        analisado_por = auth.uid(),
        analisado_em = now()
    where id = p_solicitacao_id and status = 'pendente';

  if not found then
    raise check_violation using message = 'Solicitação pendente não encontrada.';
  end if;
  return true;
end;
$$;
revoke all on function public.diretoria_recusar_solicitacao_voluntariado(uuid, text) from public, anon;
grant execute on function public.diretoria_recusar_solicitacao_voluntariado(uuid, text) to authenticated;

-- Atribuição direta do papel Tarefeiro a pessoa já cadastrada
create or replace function public.diretoria_atribuir_papel_tarefeiro(p_pessoa_id uuid)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_user_id uuid;
  v_role_id uuid;
begin
  if auth.uid() is null or not (
    public.has_system_permission('pode_gerenciar_tarefas')
    or public.has_system_permission('pode_administrar_usuarios')
  ) then
    raise insufficient_privilege using message = 'Apenas Presidente, Diretoria autorizada ou Administrador pode atribuir o papel de tarefeiro.';
  end if;
  if not exists (select 1 from public.pessoas where id = p_pessoa_id and status = 'ativo') then
    raise check_violation using message = 'Pessoa ativa não encontrada.';
  end if;

  insert into public.pessoa_vinculos (pessoa_id, vinculo, desde)
  values (p_pessoa_id, 'tarefeiro', current_date)
  on conflict (pessoa_id, vinculo) do nothing;

  select id into v_user_id from public.usuarios_sistema where pessoa_id = p_pessoa_id limit 1;
  if v_user_id is not null then
    update public.usuarios_sistema
      set perfil = case when perfil in ('administrador', 'diretoria') then perfil else 'tarefeiro' end
      where id = v_user_id;

    select id into v_role_id from public.rbac_roles where role_key = 'perfil:tarefeiro';
    if v_role_id is not null then
      insert into public.rbac_user_roles (user_id, role_id, atribuido_por)
      values (v_user_id, v_role_id, auth.uid())
      on conflict (user_id, role_id) do nothing;
    end if;
  end if;

  return true;
end;
$$;
revoke all on function public.diretoria_atribuir_papel_tarefeiro(uuid) from public, anon;
grant execute on function public.diretoria_atribuir_papel_tarefeiro(uuid) to authenticated;

commit;
