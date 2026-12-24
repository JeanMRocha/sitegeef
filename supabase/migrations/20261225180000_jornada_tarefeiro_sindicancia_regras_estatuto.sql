begin;

-- 1) Regras objetivas configuráveis pela Diretoria/Presidência (sem presumir mínimos oficiais)
create table if not exists public.geef_regras_tarefeiro (
  id boolean primary key default true check (id is true),
  meses_minimos_frequentador integer not null default 0 check (meses_minimos_frequentador >= 0),
  estudos_minimos_periodo integer not null default 0 check (estudos_minimos_periodo >= 0),
  periodo_estudos_meses integer not null default 6 check (periodo_estudos_meses between 1 and 60),
  prazo_sindicancia_dias integer not null default 60 check (prazo_sindicancia_dias between 1 and 180),
  dia_estudo_referencia text not null default 'Terça-feira' check (char_length(btrim(dia_estudo_referencia)) between 3 and 60),
  resumo_estatuto text not null default 'O ingresso e a permanência como tarefeiro seguem critérios objetivos definidos pela Diretoria e pelo Estatuto do GEEF, aplicados igualmente a todos.' check (char_length(btrim(resumo_estatuto)) between 10 and 8000),
  atualizado_por uuid references auth.users(id) on delete set null,
  atualizado_em timestamptz not null default now()
);

insert into public.geef_regras_tarefeiro (id) values (true) on conflict (id) do nothing;

alter table public.geef_regras_tarefeiro enable row level security;
revoke all on public.geef_regras_tarefeiro from anon, authenticated;
grant select on public.geef_regras_tarefeiro to anon, authenticated;
drop policy if exists geef_regras_tarefeiro_public_read on public.geef_regras_tarefeiro;
create policy geef_regras_tarefeiro_public_read
  on public.geef_regras_tarefeiro for select to anon, authenticated
  using (true);

create or replace function public.diretoria_configurar_regras_tarefeiro(
  p_meses_minimos_frequentador integer,
  p_estudos_minimos_periodo integer,
  p_periodo_estudos_meses integer,
  p_prazo_sindicancia_dias integer,
  p_dia_estudo_referencia text,
  p_resumo_estatuto text
)
returns public.geef_regras_tarefeiro
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_row public.geef_regras_tarefeiro%rowtype;
begin
  if auth.uid() is null or not (
    public.has_system_permission('pode_gerenciar_departamentos')
    or public.has_system_permission('pode_gerenciar_tarefas')
  ) then
    raise insufficient_privilege using message = 'Permissão da Diretoria/Presidência necessária para editar as regras.';
  end if;

  if coalesce(p_meses_minimos_frequentador, -1) < 0
    or coalesce(p_estudos_minimos_periodo, -1) < 0
    or coalesce(p_periodo_estudos_meses, 0) not between 1 and 60
    or coalesce(p_prazo_sindicancia_dias, 0) not between 1 and 180 then
    raise check_violation using message = 'Valores dos critérios objetivos inválidos.';
  end if;

  insert into public.geef_regras_tarefeiro (
    id, meses_minimos_frequentador, estudos_minimos_periodo, periodo_estudos_meses,
    prazo_sindicancia_dias, dia_estudo_referencia, resumo_estatuto,
    atualizado_por, atualizado_em
  ) values (
    true, p_meses_minimos_frequentador, p_estudos_minimos_periodo, p_periodo_estudos_meses,
    p_prazo_sindicancia_dias,
    coalesce(nullif(btrim(p_dia_estudo_referencia), ''), 'Terça-feira'),
    coalesce(nullif(btrim(p_resumo_estatuto), ''), 'Critérios objetivos definidos pela Diretoria do GEEF.'),
    auth.uid(), now()
  )
  on conflict (id) do update set
    meses_minimos_frequentador = excluded.meses_minimos_frequentador,
    estudos_minimos_periodo = excluded.estudos_minimos_periodo,
    periodo_estudos_meses = excluded.periodo_estudos_meses,
    prazo_sindicancia_dias = excluded.prazo_sindicancia_dias,
    dia_estudo_referencia = excluded.dia_estudo_referencia,
    resumo_estatuto = excluded.resumo_estatuto,
    atualizado_por = excluded.atualizado_por,
    atualizado_em = excluded.atualizado_em
  returning * into v_row;

  return v_row;
end;
$$;
revoke all on function public.diretoria_configurar_regras_tarefeiro(integer, integer, integer, integer, text, text) from public, anon;
grant execute on function public.diretoria_configurar_regras_tarefeiro(integer, integer, integer, integer, text, text) to authenticated;

-- 2) Rotina especial em public.funcoes (ex.: Músico / Apoio Musical)
alter table public.funcoes
  add column if not exists rotina_especial boolean not null default false,
  add column if not exists regra_rotina_especial text;

insert into public.funcoes (nome, escalavel, ativo, descricao, rotina_especial, regra_rotina_especial)
values (
  'Músico / Apoio Musical',
  true,
  true,
  'Apoio musical em reuniões públicas, passes e eventos.',
  true,
  'Função técnica/artística com rotina própria de habilitação definida pela Diretoria.'
)
on conflict (nome) do update set
  rotina_especial = true,
  regra_rotina_especial = coalesce(nullif(btrim(public.funcoes.regra_rotina_especial), ''), excluded.regra_rotina_especial),
  descricao = coalesce(nullif(btrim(public.funcoes.descricao), ''), excluded.descricao);

-- 3) Permitir leitura pública de normas ativas (para /estatuto-e-regras) sem expor has_system_permission a anon
drop policy if exists departamento_normas_select on public.departamento_normas;
drop policy if exists departamento_normas_public_read on public.departamento_normas;
create policy departamento_normas_public_read
  on public.departamento_normas for select to anon, authenticated
  using (ativo is true);
drop policy if exists departamento_normas_admin_read on public.departamento_normas;
create policy departamento_normas_admin_read
  on public.departamento_normas for select to authenticated
  using (public.has_system_permission('pode_gerenciar_departamentos'));
grant select on public.departamento_normas to anon, authenticated;

-- Permitir leitura pública de funcoes com rotina especial para /estatuto-e-regras
grant select on public.funcoes to anon;
drop policy if exists funcoes_public_read on public.funcoes;
create policy funcoes_public_read
  on public.funcoes for select to anon, authenticated
  using (ativo is true);

-- 4) Fechar envio anônimo em registrar_solicitacao_voluntariado
revoke execute on function public.registrar_solicitacao_voluntariado(text, text, uuid, text, uuid[], boolean) from anon, public;

-- 5) Candidaturas guiadas internas e trilha imutável de sindicância/decisão (60 dias)
create table if not exists public.candidaturas_tarefeiro (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  pessoa_id uuid not null references public.pessoas(id) on delete cascade,
  status text not null default 'rascunho'
    check (status in ('rascunho', 'enviada', 'em_sindicancia', 'em_reuniao_diretoria', 'aprovada', 'negada')),
  respostas_guiadas jsonb not null default '{}'::jsonb,
  departamento_id uuid references public.departamentos(id) on delete set null,
  funcao_ids uuid[] not null default '{}'::uuid[],
  usa_rotina_especial boolean not null default false,
  enviada_em timestamptz,
  prazo_analise_em timestamptz,
  meses_frequentador_apurado integer,
  presencas_estudo_apuradas integer,
  criterios_atendidos boolean,
  snapshot_regras jsonb,
  decisao_motivo text,
  decisao_regras_referencia text,
  decidido_por uuid references auth.users(id) on delete set null,
  decidido_em timestamptz,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create index if not exists candidaturas_tarefeiro_user_idx
  on public.candidaturas_tarefeiro (user_id, criado_em desc);
create index if not exists candidaturas_tarefeiro_status_prazo_idx
  on public.candidaturas_tarefeiro (status, prazo_analise_em);

create table if not exists public.candidatura_tarefeiro_eventos (
  id uuid primary key default gen_random_uuid(),
  candidatura_id uuid not null references public.candidaturas_tarefeiro(id) on delete cascade,
  status_anterior text,
  status_novo text not null,
  motivo text,
  regras_referencia text,
  realizado_por uuid references auth.users(id) on delete set null,
  criado_em timestamptz not null default now()
);

create index if not exists candidatura_tarefeiro_eventos_cand_idx
  on public.candidatura_tarefeiro_eventos (candidatura_id, criado_em desc);

create or replace function public.candidatura_evento_imutavel()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  raise exception 'A trilha de eventos da candidatura de tarefeiro é imutável.';
end;
$$;

drop trigger if exists candidatura_tarefeiro_eventos_no_mut on public.candidatura_tarefeiro_eventos;
create trigger candidatura_tarefeiro_eventos_no_mut
  before update or delete on public.candidatura_tarefeiro_eventos
  for each row execute function public.candidatura_evento_imutavel();

alter table public.candidaturas_tarefeiro enable row level security;
revoke all on public.candidaturas_tarefeiro from anon, authenticated;
grant select on public.candidaturas_tarefeiro to authenticated;
drop policy if exists candidaturas_tarefeiro_select on public.candidaturas_tarefeiro;
create policy candidaturas_tarefeiro_select
  on public.candidaturas_tarefeiro for select to authenticated
  using (
    user_id = auth.uid()
    or public.has_system_permission('pode_gerenciar_tarefas')
    or public.has_system_permission('pode_administrar_usuarios')
  );

alter table public.candidatura_tarefeiro_eventos enable row level security;
revoke all on public.candidatura_tarefeiro_eventos from anon, authenticated;
grant select on public.candidatura_tarefeiro_eventos to authenticated;
drop policy if exists candidatura_tarefeiro_eventos_select on public.candidatura_tarefeiro_eventos;
create policy candidatura_tarefeiro_eventos_select
  on public.candidatura_tarefeiro_eventos for select to authenticated
  using (
    exists (
      select 1 from public.candidaturas_tarefeiro c
      where c.id = candidatura_id
        and (
          c.user_id = auth.uid()
          or public.has_system_permission('pode_gerenciar_tarefas')
          or public.has_system_permission('pode_administrar_usuarios')
        )
    )
  );

-- RPC para usuário logado salvar rascunho guiado ou enviar para Diretoria (prazo 60 dias)
create or replace function public.titular_salvar_candidatura_tarefeiro(
  p_respostas jsonb default '{}'::jsonb,
  p_departamento_id uuid default null,
  p_funcao_ids uuid[] default '{}'::uuid[],
  p_usa_rotina_especial boolean default false,
  p_enviar boolean default false
)
returns public.candidaturas_tarefeiro
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_pessoa_id uuid;
  v_pessoa_criado_em timestamptz;
  v_pessoa_nome text;
  v_cand public.candidaturas_tarefeiro%rowtype;
  v_regras public.geef_regras_tarefeiro%rowtype;
  v_meses integer := 0;
  v_presencas integer := 0;
  v_atendidos boolean := false;
  v_pres_pessoa_id uuid;
begin
  if auth.uid() is null then
    raise insufficient_privilege using message = 'Autenticação necessária.';
  end if;

  select u.pessoa_id, p.criado_em, p.nome
    into v_pessoa_id, v_pessoa_criado_em, v_pessoa_nome
    from public.usuarios_sistema u
    join public.pessoas p on p.id = u.pessoa_id
    where u.id = auth.uid();

  if v_pessoa_id is null then
    raise check_violation using message = 'Seu usuário precisa estar vinculado a uma pessoa cadastrada para iniciar a jornada.';
  end if;

  if exists (
    select 1 from public.candidaturas_tarefeiro
    where user_id = auth.uid()
      and status in ('enviada', 'em_sindicancia', 'em_reuniao_diretoria')
  ) then
    raise check_violation using message = 'Já existe uma candidatura em análise pela Diretoria.';
  end if;

  select * into v_cand
    from public.candidaturas_tarefeiro
    where user_id = auth.uid() and status = 'rascunho'
    order by criado_em desc
    limit 1
    for update;

  if not found then
    insert into public.candidaturas_tarefeiro (
      user_id, pessoa_id, status, respostas_guiadas, departamento_id, funcao_ids, usa_rotina_especial
    ) values (
      auth.uid(), v_pessoa_id, 'rascunho', coalesce(p_respostas, '{}'::jsonb),
      p_departamento_id, coalesce(p_funcao_ids, '{}'::uuid[]), coalesce(p_usa_rotina_especial, false)
    ) returning * into v_cand;
  else
    update public.candidaturas_tarefeiro
      set respostas_guiadas = coalesce(p_respostas, '{}'::jsonb),
          departamento_id = p_departamento_id,
          funcao_ids = coalesce(p_funcao_ids, '{}'::uuid[]),
          usa_rotina_especial = coalesce(p_usa_rotina_especial, false),
          atualizado_em = now()
      where id = v_cand.id
      returning * into v_cand;
  end if;

  if coalesce(p_enviar, false) is true then
    select * into v_regras from public.geef_regras_tarefeiro where id is true;
    v_meses := greatest(0, floor(extract(epoch from (now() - coalesce(v_pessoa_criado_em, now()))) / (30 * 86400))::integer);

    select count(*)::integer into v_presencas
      from public.frequencias_estudo f
      where f.pessoa_id = v_pessoa_id
        and f.presente is true
        and f.data >= (current_date - (coalesce(v_regras.periodo_estudos_meses, 6) || ' months')::interval)::date;

    v_atendidos := coalesce(v_cand.usa_rotina_especial, false)
      or (v_meses >= coalesce(v_regras.meses_minimos_frequentador, 0)
          and v_presencas >= coalesce(v_regras.estudos_minimos_periodo, 0));

    update public.candidaturas_tarefeiro
      set status = 'enviada',
          enviada_em = now(),
          prazo_analise_em = now() + (coalesce(v_regras.prazo_sindicancia_dias, 60) || ' days')::interval,
          meses_frequentador_apurado = v_meses,
          presencas_estudo_apuradas = v_presencas,
          criterios_atendidos = v_atendidos,
          snapshot_regras = to_jsonb(v_regras),
          atualizado_em = now()
      where id = v_cand.id
      returning * into v_cand;

    insert into public.candidatura_tarefeiro_eventos (
      candidatura_id, status_anterior, status_novo, motivo, regras_referencia, realizado_por
    ) values (
      v_cand.id, 'rascunho', 'enviada',
      'Candidatura enviada pelo usuário para sindicância e reunião da Diretoria.',
      format(
        'Mínimo %s mês(es) frequentador; %s presença(s) nos últimos %s mês(es); prazo %s dias.',
        v_regras.meses_minimos_frequentador, v_regras.estudos_minimos_periodo,
        v_regras.periodo_estudos_meses, v_regras.prazo_sindicancia_dias
      ),
      auth.uid()
    );

    -- Notifica a Presidência (usuários com papel perfil:presidente e pessoa vinculada)
    for v_pres_pessoa_id in
      select distinct u.pessoa_id
      from public.rbac_user_roles ur
      join public.rbac_roles r on r.id = ur.role_id and r.role_key = 'perfil:presidente'
      join public.usuarios_sistema u on u.id = ur.user_id
      where u.pessoa_id is not null
    loop
      insert into public.notificacoes (pessoa_id, tipo, titulo, mensagem, canal, status, modulo_origem)
      values (
        v_pres_pessoa_id,
        'candidatura_tarefeiro',
        'Nova candidatura a tarefeiro',
        format('%s enviou candidatura a tarefeiro. Prazo de análise: %s dias.', coalesce(v_pessoa_nome, 'Usuário'), v_regras.prazo_sindicancia_dias),
        'interno',
        'pendente',
        'governanca'
      );
    end loop;
  end if;

  return v_cand;
end;
$$;
revoke all on function public.titular_salvar_candidatura_tarefeiro(jsonb, uuid, uuid[], boolean, boolean) from public, anon;
grant execute on function public.titular_salvar_candidatura_tarefeiro(jsonb, uuid, uuid[], boolean, boolean) to authenticated;

-- RPC de tramitação exclusiva da Presidência/Diretoria/Admin (bilhete obrigatório em caso de negativa)
create or replace function public.diretoria_tramitar_candidatura_tarefeiro(
  p_candidatura_id uuid,
  p_novo_status text,
  p_motivo text default null,
  p_regras_referencia text default null
)
returns public.candidaturas_tarefeiro
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_cand public.candidaturas_tarefeiro%rowtype;
  v_old_status text;
  v_funcao_id uuid;
  v_role_id uuid;
begin
  if auth.uid() is null or not (
    public.has_system_permission('pode_gerenciar_tarefas')
    or public.has_system_permission('pode_administrar_usuarios')
  ) then
    raise insufficient_privilege using message = 'Apenas Presidente, Diretoria autorizada ou Administrador pode tramitar candidaturas.';
  end if;

  if p_novo_status not in ('em_sindicancia', 'em_reuniao_diretoria', 'aprovada', 'negada') then
    raise check_violation using message = 'Status de tramitação inválido.';
  end if;

  if p_novo_status = 'negada' and nullif(btrim(p_motivo), '') is null then
    raise check_violation using message = 'Informe o motivo objetivo para o bilhete de devolutiva.';
  end if;

  select * into v_cand from public.candidaturas_tarefeiro where id = p_candidatura_id for update;
  if not found then
    raise check_violation using message = 'Candidatura não encontrada.';
  end if;
  if v_cand.status in ('aprovada', 'negada') then
    raise check_violation using message = 'Esta candidatura já foi finalizada.';
  end if;
  if v_cand.status = 'rascunho' then
    raise check_violation using message = 'A candidatura ainda está em rascunho pelo usuário.';
  end if;

  v_old_status := v_cand.status;

  update public.candidaturas_tarefeiro
    set status = p_novo_status,
        decisao_motivo = case when p_novo_status in ('aprovada', 'negada') then nullif(btrim(p_motivo), '') else decisao_motivo end,
        decisao_regras_referencia = case when p_novo_status in ('aprovada', 'negada') then nullif(btrim(p_regras_referencia), '') else decisao_regras_referencia end,
        decidido_por = case when p_novo_status in ('aprovada', 'negada') then auth.uid() else decidido_por end,
        decidido_em = case when p_novo_status in ('aprovada', 'negada') then now() else decidido_em end,
        atualizado_em = now()
    where id = v_cand.id
    returning * into v_cand;

  insert into public.candidatura_tarefeiro_eventos (
    candidatura_id, status_anterior, status_novo, motivo, regras_referencia, realizado_por
  ) values (
    v_cand.id, v_old_status, p_novo_status,
    nullif(btrim(p_motivo), ''), nullif(btrim(p_regras_referencia), ''), auth.uid()
  );

  if p_novo_status = 'aprovada' then
    insert into public.pessoa_vinculos (pessoa_id, vinculo, desde)
    values (v_cand.pessoa_id, 'tarefeiro', current_date)
    on conflict (pessoa_id, vinculo) do nothing;

    update public.usuarios_sistema
      set perfil = case when perfil in ('administrador', 'diretoria') then perfil else 'tarefeiro' end
      where id = v_cand.user_id;

    select id into v_role_id from public.rbac_roles where role_key = 'perfil:tarefeiro';
    if v_role_id is not null then
      insert into public.rbac_user_roles (user_id, role_id, atribuido_por)
      values (v_cand.user_id, v_role_id, auth.uid())
      on conflict (user_id, role_id) do nothing;
    end if;

    if v_cand.departamento_id is not null then
      insert into public.departamento_membros (departamento_id, pessoa_id, cargo, desde)
      values (v_cand.departamento_id, v_cand.pessoa_id, 'Tarefeiro', current_date)
      on conflict (departamento_id, pessoa_id) do nothing;
    end if;

    foreach v_funcao_id in array coalesce(v_cand.funcao_ids, '{}'::uuid[])
    loop
      if exists (select 1 from public.funcoes where id = v_funcao_id) then
        insert into public.tarefeiro_funcoes (pessoa_id, funcao_id, habilitado, observacao)
        values (v_cand.pessoa_id, v_funcao_id, false, 'Candidatura aprovada pela Diretoria (aguardando habilitação técnica)')
        on conflict (pessoa_id, funcao_id) do nothing;
      end if;
    end loop;

    insert into public.notificacoes (pessoa_id, tipo, titulo, mensagem, canal, status, modulo_origem)
    values (
      v_cand.pessoa_id,
      'candidatura_tarefeiro_decisao',
      'Candidatura a tarefeiro aprovada',
      'Parabéns! Sua candidatura foi aprovada pela Diretoria do GEEF. Acesse Minha Área para assinar seus termos e acompanhar suas tarefas.',
      'interno',
      'pendente',
      'governanca'
    );
  elsif p_novo_status = 'negada' then
    insert into public.notificacoes (pessoa_id, tipo, titulo, mensagem, canal, status, modulo_origem)
    values (
      v_cand.pessoa_id,
      'candidatura_tarefeiro_decisao',
      'Devolutiva da candidatura a tarefeiro',
      format(
        'Motivo: %s%s',
        btrim(p_motivo),
        case when nullif(btrim(p_regras_referencia), '') is not null then E'\nRegras de referência: ' || btrim(p_regras_referencia) else '' end
      ),
      'interno',
      'pendente',
      'governanca'
    );
  end if;

  return v_cand;
end;
$$;
revoke all on function public.diretoria_tramitar_candidatura_tarefeiro(uuid, text, text, text) from public, anon;
grant execute on function public.diretoria_tramitar_candidatura_tarefeiro(uuid, text, text, text) to authenticated;

commit;
