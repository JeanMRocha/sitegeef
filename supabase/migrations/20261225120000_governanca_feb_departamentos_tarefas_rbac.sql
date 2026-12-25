begin;

-- 1) Permissões RBAC de governança (departamentos e tarefas institucionais)
insert into public.rbac_permissions (permission_key, nome, modulo)
values
  ('pode_gerenciar_tarefas', 'Gerenciar e atribuir tarefas', 'geef'),
  ('pode_gerenciar_departamentos', 'Gerenciar departamentos e funções', 'geef')
on conflict (permission_key) do nothing;

-- 2) Papéis institucionais: Presidente, Tesoureiro e Tarefeiro
insert into public.rbac_roles (role_key, nome, modulo, descricao, sistema, ativo)
values
  ('perfil:presidente', 'Presidente', 'geef', 'Direção institucional: gerencia departamentos, funções, pessoas e atribuição de tarefas.', true, true),
  ('perfil:tesoureiro', 'Tesoureiro', 'geef', 'Gestão financeira institucional, conciliação bancária e aprovação de aquisições.', true, true),
  ('perfil:tarefeiro', 'Tarefeiro', 'geef', 'Trabalhador cadastrado com acesso à própria área e execução das tarefas atribuídas.', true, true)
on conflict (role_key) do update set
  nome = excluded.nome,
  descricao = excluded.descricao,
  sistema = true,
  ativo = true;

-- Administrador recebe também as novas permissões de governança.
insert into public.rbac_role_permissions (role_id, permission_id)
select r.id, p.id
from public.rbac_roles r
join public.rbac_permissions p on p.permission_key in ('pode_gerenciar_tarefas', 'pode_gerenciar_departamentos')
where r.role_key = 'perfil:administrador'
on conflict do nothing;

-- Presidente
insert into public.rbac_role_permissions (role_id, permission_id)
select r.id, p.id
from public.rbac_roles r
join public.rbac_permissions p on p.permission_key in (
  'pode_gerenciar_tarefas',
  'pode_gerenciar_departamentos',
  'pode_pessoas',
  'pode_escalas',
  'pode_publicar',
  'pode_atendimento',
  'pode_biblioteca_consultar',
  'pode_aprovar_aquisicoes_biblioteca',
  'pode_administrar_usuarios'
)
where r.role_key = 'perfil:presidente'
on conflict do nothing;

-- Tesoureiro
insert into public.rbac_role_permissions (role_id, permission_id)
select r.id, p.id
from public.rbac_roles r
join public.rbac_permissions p on p.permission_key in (
  'pode_financeiro',
  'pode_aprovar_aquisicoes_biblioteca'
)
where r.role_key = 'perfil:tesoureiro'
on conflict do nothing;

-- 3) Departamentos Base FEB (OCE/FEB) ativáveis + Funções por departamento com responsáveis
alter table public.departamentos
  add column if not exists codigo_feb text unique,
  add column if not exists base_feb boolean not null default false,
  add column if not exists ordem_exibicao integer not null default 100;

with feb_base(nome, codigo_feb, ordem_exibicao, ativo_padrao, descricao) as (
  values
    ('Atendimento Espiritual', 'FEB-AE', 10, true, 'Área base OCE/FEB: recepção, atendimento fraterno, explanação do Evangelho, passe e irradiação.'),
    ('Estudos Doutrinários', 'FEB-ESDE', 20, true, 'Área base OCE/FEB: grupos de estudo sistematizado da Doutrina Espírita (ESDE/EADE).'),
    ('Mediunidade', 'FEB-MED', 30, true, 'Área base OCE/FEB: estudo e prática mediúnica conforme orientação doutrinária.'),
    ('APSE', 'FEB-APSE', 40, true, 'Área base OCE/FEB: Assistência e Promoção Social Espírita.'),
    ('Evangelização Infantil', 'FEB-DIJ-INF', 50, true, 'Área base OCE/FEB: infância (DIJ).'),
    ('Juventude / Mocidade', 'FEB-DIJ-JUV', 55, true, 'Área base OCE/FEB: juventude e mocidade espírita (DIJ).'),
    ('Família', 'FEB-FAM', 60, false, 'Área base OCE/FEB (opcional/ativável): ações voltadas às famílias e Evangelho no Lar.'),
    ('Comunicação Social Espírita', 'FEB-CSE', 70, true, 'Área base OCE/FEB: divulgação, agenda, publicações e canais institucionais.'),
    ('Arte', 'FEB-ARTE', 80, false, 'Área base OCE/FEB (opcional/ativável): expressões artísticas e culturais espíritas.'),
    ('Biblioteca', 'FEB-LIV-BIB', 90, true, 'Área base OCE/FEB (Livro Espírita): acervo bibliográfico e empréstimos.'),
    ('Livraria', 'FEB-LIV-COM', 95, true, 'Área base OCE/FEB (Livro Espírita): difusão e venda de obras espíritas.'),
    ('Reuniões Virtuais', 'FEB-VIRT', 100, true, 'Área base OCE/FEB (Dimensão virtual): apoio a reuniões e estudos online.'),
    ('Gestão / Diretoria', 'FEB-GEST', 110, true, 'Gestão institucional: presidência, coordenação geral e planejamento.'),
    ('Financeiro', 'FEB-FIN', 120, true, 'Gestão institucional: tesouraria, contabilidade e conciliação bancária.'),
    ('Secretaria', 'FEB-SEC', 130, true, 'Gestão institucional: atas, registros e documentação interna.'),
    ('Patrimônio', 'FEB-PAT', 140, true, 'Gestão institucional: bens, manutenção e inventário patrimonial.')
)
insert into public.departamentos (nome, codigo_feb, base_feb, ordem_exibicao, ativo, descricao)
select fb.nome, fb.codigo_feb, true, fb.ordem_exibicao, fb.ativo_padrao, fb.descricao
from feb_base fb
on conflict (nome) do update set
  codigo_feb = coalesce(public.departamentos.codigo_feb, excluded.codigo_feb),
  base_feb = true,
  ordem_exibicao = excluded.ordem_exibicao,
  descricao = coalesce(nullif(btrim(public.departamentos.descricao), ''), excluded.descricao);

create table if not exists public.departamento_funcoes (
  id uuid primary key default gen_random_uuid(),
  departamento_id uuid not null references public.departamentos(id) on delete cascade,
  nome text not null check (char_length(btrim(nome)) between 2 and 120),
  descricao text check (descricao is null or char_length(descricao) <= 1000),
  responsavel_id uuid references public.pessoas(id) on delete set null,
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create unique index if not exists departamento_funcoes_depto_nome_uidx
  on public.departamento_funcoes (departamento_id, lower(btrim(nome)));

alter table public.departamento_funcoes enable row level security;
revoke all on public.departamento_funcoes from anon, authenticated;
grant select on public.departamento_funcoes to authenticated;
drop policy if exists departamento_funcoes_select on public.departamento_funcoes;
create policy departamento_funcoes_select
  on public.departamento_funcoes for select to authenticated
  using (true);

create or replace function public.geef_toggle_departamento_ativo(
  p_departamento_id uuid,
  p_ativo boolean
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if auth.uid() is null or not public.has_system_permission('pode_gerenciar_departamentos') then
    raise insufficient_privilege using message = 'Permissão para gerenciar departamentos necessária.';
  end if;
  update public.departamentos
    set ativo = coalesce(p_ativo, false)
    where id = p_departamento_id;
  if not found then
    raise check_violation using message = 'Departamento não encontrado.';
  end if;
  return true;
end;
$$;
revoke all on function public.geef_toggle_departamento_ativo(uuid, boolean) from public, anon;
grant execute on function public.geef_toggle_departamento_ativo(uuid, boolean) to authenticated;

create or replace function public.geef_salvar_departamento_funcao(
  p_departamento_id uuid,
  p_nome text,
  p_descricao text default null,
  p_responsavel_id uuid default null,
  p_funcao_id uuid default null
)
returns public.departamento_funcoes
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_row public.departamento_funcoes%rowtype;
begin
  if auth.uid() is null or not public.has_system_permission('pode_gerenciar_departamentos') then
    raise insufficient_privilege using message = 'Permissão para gerenciar departamentos e funções necessária.';
  end if;
  if nullif(btrim(p_nome), '') is null or char_length(btrim(p_nome)) < 2 then
    raise check_violation using message = 'Informe um nome válido para a função.';
  end if;
  if not exists (select 1 from public.departamentos where id = p_departamento_id) then
    raise check_violation using message = 'Departamento não encontrado.';
  end if;
  if p_responsavel_id is not null and not exists (select 1 from public.pessoas where id = p_responsavel_id) then
    raise check_violation using message = 'Pessoa responsável não encontrada.';
  end if;

  if p_funcao_id is not null then
    update public.departamento_funcoes
      set nome = btrim(p_nome),
          descricao = nullif(btrim(p_descricao), ''),
          responsavel_id = p_responsavel_id,
          atualizado_em = now()
      where id = p_funcao_id and departamento_id = p_departamento_id
      returning * into v_row;
    if not found then
      raise check_violation using message = 'Função não encontrada neste departamento.';
    end if;
  else
    insert into public.departamento_funcoes (
      departamento_id, nome, descricao, responsavel_id, ativo
    ) values (
      p_departamento_id, btrim(p_nome), nullif(btrim(p_descricao), ''), p_responsavel_id, true
    )
    on conflict (departamento_id, (lower(btrim(nome)))) do update set
      descricao = excluded.descricao,
      responsavel_id = excluded.responsavel_id,
      ativo = true,
      atualizado_em = now()
    returning * into v_row;
  end if;

  return v_row;
end;
$$;
revoke all on function public.geef_salvar_departamento_funcao(uuid, text, text, uuid, uuid) from public, anon;
grant execute on function public.geef_salvar_departamento_funcao(uuid, text, text, uuid, uuid) to authenticated;

create or replace function public.geef_toggle_departamento_funcao(
  p_funcao_id uuid,
  p_ativo boolean
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if auth.uid() is null or not public.has_system_permission('pode_gerenciar_departamentos') then
    raise insufficient_privilege using message = 'Permissão para gerenciar departamentos e funções necessária.';
  end if;
  update public.departamento_funcoes
    set ativo = coalesce(p_ativo, false),
        atualizado_em = now()
    where id = p_funcao_id;
  if not found then
    raise check_violation using message = 'Função não encontrada.';
  end if;
  return true;
end;
$$;
revoke all on function public.geef_toggle_departamento_funcao(uuid, boolean) from public, anon;
grant execute on function public.geef_toggle_departamento_funcao(uuid, boolean) to authenticated;

-- 4) Tarefas Institucionais (atribuídas pelo Presidente / Admin a Tarefeiros)
create table if not exists public.tarefas_institucionais (
  id uuid primary key default gen_random_uuid(),
  titulo text not null check (char_length(btrim(titulo)) between 3 and 200),
  descricao text check (descricao is null or char_length(descricao) <= 2000),
  departamento_id uuid references public.departamentos(id) on delete set null,
  departamento_funcao_id uuid references public.departamento_funcoes(id) on delete set null,
  atribuida_para_pessoa_id uuid not null references public.pessoas(id) on delete restrict,
  atribuida_por_user_id uuid not null references auth.users(id) on delete restrict,
  prioridade text not null default 'media' check (prioridade in ('baixa', 'media', 'alta')),
  status text not null default 'pendente' check (status in ('pendente', 'em_andamento', 'concluida', 'cancelada')),
  prazo date,
  concluida_em timestamptz,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create index if not exists tarefas_institucionais_pessoa_status_idx
  on public.tarefas_institucionais (atribuida_para_pessoa_id, status, criado_em desc);
create index if not exists tarefas_institucionais_departamento_idx
  on public.tarefas_institucionais (departamento_id, status);

alter table public.tarefas_institucionais enable row level security;
revoke all on public.tarefas_institucionais from anon, authenticated;
grant select on public.tarefas_institucionais to authenticated;

drop policy if exists tarefas_institucionais_select on public.tarefas_institucionais;
create policy tarefas_institucionais_select
  on public.tarefas_institucionais for select to authenticated
  using (
    public.has_system_permission('pode_gerenciar_tarefas')
    or exists (
      select 1 from public.usuarios_sistema u
      where u.id = auth.uid()
        and u.pessoa_id = tarefas_institucionais.atribuida_para_pessoa_id
    )
  );

create or replace function public.presidente_criar_tarefa(
  p_titulo text,
  p_atribuida_para_pessoa_id uuid,
  p_descricao text default null,
  p_departamento_id uuid default null,
  p_departamento_funcao_id uuid default null,
  p_prioridade text default 'media',
  p_prazo date default null
)
returns public.tarefas_institucionais
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_tarefa public.tarefas_institucionais%rowtype;
begin
  if auth.uid() is null or not public.has_system_permission('pode_gerenciar_tarefas') then
    raise insufficient_privilege using message = 'Apenas Presidente ou Administrador pode atribuir tarefas.';
  end if;
  if nullif(btrim(p_titulo), '') is null or char_length(btrim(p_titulo)) < 3 then
    raise check_violation using message = 'Informe um título com pelo menos 3 caracteres.';
  end if;
  if p_prioridade not in ('baixa', 'media', 'alta') then
    raise check_violation using message = 'Prioridade inválida.';
  end if;
  if not exists (select 1 from public.pessoas where id = p_atribuida_para_pessoa_id and status = 'ativo') then
    raise check_violation using message = 'Tarefeiro (pessoa ativa) não encontrado.';
  end if;
  if p_departamento_funcao_id is not null and not exists (
    select 1 from public.departamento_funcoes where id = p_departamento_funcao_id
  ) then
    raise check_violation using message = 'Função do departamento não encontrada.';
  end if;

  insert into public.tarefas_institucionais (
    titulo, descricao, departamento_id, departamento_funcao_id,
    atribuida_para_pessoa_id, atribuida_por_user_id, prioridade, prazo
  ) values (
    btrim(p_titulo), nullif(btrim(p_descricao), ''), p_departamento_id, p_departamento_funcao_id,
    p_atribuida_para_pessoa_id, auth.uid(), p_prioridade, p_prazo
  ) returning * into v_tarefa;

  return v_tarefa;
end;
$$;
revoke all on function public.presidente_criar_tarefa(text, uuid, text, uuid, uuid, text, date) from public, anon;
grant execute on function public.presidente_criar_tarefa(text, uuid, text, uuid, uuid, text, date) to authenticated;

create or replace function public.presidente_atualizar_status_tarefa(
  p_tarefa_id uuid,
  p_status text
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if auth.uid() is null or not public.has_system_permission('pode_gerenciar_tarefas') then
    raise insufficient_privilege using message = 'Apenas Presidente ou Administrador pode gerenciar tarefas.';
  end if;
  if p_status not in ('pendente', 'em_andamento', 'concluida', 'cancelada') then
    raise check_violation using message = 'Status de tarefa inválido.';
  end if;

  update public.tarefas_institucionais
    set status = p_status,
        concluida_em = case when p_status = 'concluida' then coalesce(concluida_em, now()) else null end,
        atualizado_em = now()
    where id = p_tarefa_id;
  if not found then
    raise check_violation using message = 'Tarefa não encontrada.';
  end if;
  return true;
end;
$$;
revoke all on function public.presidente_atualizar_status_tarefa(uuid, text) from public, anon;
grant execute on function public.presidente_atualizar_status_tarefa(uuid, text) to authenticated;

create or replace function public.tarefeiro_atualizar_status_tarefa(
  p_tarefa_id uuid,
  p_status text
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_pessoa_id uuid;
begin
  if auth.uid() is null then
    raise insufficient_privilege using message = 'Autenticação necessária.';
  end if;
  if p_status not in ('pendente', 'em_andamento', 'concluida') then
    raise check_violation using message = 'Status inválido para atualização pelo tarefeiro.';
  end if;

  select pessoa_id into v_pessoa_id from public.usuarios_sistema where id = auth.uid();
  if v_pessoa_id is null then
    raise insufficient_privilege using message = 'Usuário não possui pessoa vinculada.';
  end if;

  update public.tarefas_institucionais
    set status = p_status,
        concluida_em = case when p_status = 'concluida' then coalesce(concluida_em, now()) else null end,
        atualizado_em = now()
    where id = p_tarefa_id
      and atribuida_para_pessoa_id = v_pessoa_id;
  if not found then
    raise insufficient_privilege using message = 'Tarefa não encontrada ou não atribuída a você.';
  end if;
  return true;
end;
$$;
revoke all on function public.tarefeiro_atualizar_status_tarefa(uuid, text) from public, anon;
grant execute on function public.tarefeiro_atualizar_status_tarefa(uuid, text) to authenticated;

commit;
