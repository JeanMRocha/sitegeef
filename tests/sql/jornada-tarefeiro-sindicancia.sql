\set ON_ERROR_STOP on
begin;

select id::text as presidente_user_id from auth.users where email = 'qa-presidente@geef.local' \gset
select id::text as leitor_user_id from auth.users where email = 'fixture-leitura@geef.local' \gset
select pessoa_id::text as leitor_pessoa_id from public.usuarios_sistema where id = :'leitor_user_id'::uuid \gset
select pessoa_id::text as presidente_pessoa_id from public.usuarios_sistema where id = :'presidente_user_id'::uuid \gset

-- Cria turma e 1 presença sintética de estudo (para testar apuração automática)
insert into public.cursos_estudo (nome, ativo) values ('Curso QA Estudo Terça', true)
returning id::text as qa_curso_id \gset
insert into public.turmas_estudo (curso_id, horario, status)
values (:'qa_curso_id'::uuid, 'Terça-feira 19:30', 'em_andamento')
returning id::text as qa_turma_id \gset
insert into public.frequencias_estudo (turma_id, pessoa_id, data, presente)
values (:'qa_turma_id'::uuid, :'leitor_pessoa_id'::uuid, current_date - 7, true);

-- 1) Presidente configura critérios objetivos (mín. 0 meses, 2 estudos em 6 meses, prazo 60 dias)
set local role authenticated;
select set_config('request.jwt.claim.sub', :'presidente_user_id', true);
select public.diretoria_configurar_regras_tarefeiro(
  0, 2, 6, 60, 'Terça-feira', 'Critérios objetivos oficiais de QA.'
);
reset role;

-- 2) Usuário comum (leitor) salva rascunho e envia candidatura
set local role authenticated;
select set_config('request.jwt.claim.sub', :'leitor_user_id', true);
select public.titular_salvar_candidatura_tarefeiro(
  '{"motivacao":"Servir na casa"}'::jsonb, null, '{}'::uuid[], false, false
);
select ((public.titular_salvar_candidatura_tarefeiro(
  '{"motivacao":"Servir na casa","disponibilidade":"Terças e Quintas"}'::jsonb, null, '{}'::uuid[], false, true
)).id)::text as qa_cand_1 \gset
reset role;

select set_config('qa.cand_1', :'qa_cand_1', true);
select set_config('qa.presidente_pessoa_id', :'presidente_pessoa_id', true);
select set_config('qa.leitor_pessoa_id', :'leitor_pessoa_id', true);

do $$
declare v_cand public.candidaturas_tarefeiro%rowtype;
begin
  select * into v_cand from public.candidaturas_tarefeiro where id = current_setting('qa.cand_1')::uuid;
  if v_cand.presencas_estudo_apuradas <> 1 or v_cand.criterios_atendidos is not false then
    raise exception 'Apuração incorreta: presencas=%, atendidos=%', v_cand.presencas_estudo_apuradas, v_cand.criterios_atendidos;
  end if;
  if not exists (
    select 1 from public.notificacoes
    where pessoa_id = current_setting('qa.presidente_pessoa_id')::uuid
      and tipo = 'candidatura_tarefeiro'
  ) then
    raise exception 'Presidência não foi notificada da nova candidatura';
  end if;
end;
$$;

-- 3) Presidente tramita para sindicância -> reunião -> testa negativa sem motivo (falha) -> nega com bilhete
set local role authenticated;
select set_config('request.jwt.claim.sub', :'presidente_user_id', true);
select public.diretoria_tramitar_candidatura_tarefeiro(current_setting('qa.cand_1')::uuid, 'em_sindicancia', 'Sindicância aberta');
select public.diretoria_tramitar_candidatura_tarefeiro(current_setting('qa.cand_1')::uuid, 'em_reuniao_diretoria', 'Em pauta');

do $$
declare v_blocked boolean := false;
begin
  begin
    perform public.diretoria_tramitar_candidatura_tarefeiro(current_setting('qa.cand_1')::uuid, 'negada', null, null);
  exception when check_violation then v_blocked := true;
  end;
  if not v_blocked then raise exception 'Negativa sem motivo não foi bloqueada'; end if;
end;
$$;

select public.diretoria_tramitar_candidatura_tarefeiro(
  current_setting('qa.cand_1')::uuid,
  'negada',
  'Apenas 1 presença nos estudos nos últimos 6 meses (mínimo exigido: 2).',
  'Estatuto e Regras — Critérios de Ingresso'
);
reset role;

do $$
begin
  if not exists (
    select 1 from public.notificacoes
    where pessoa_id = current_setting('qa.leitor_pessoa_id')::uuid
      and tipo = 'candidatura_tarefeiro_decisao'
      and mensagem like '%mínimo exigido: 2%'
  ) then
    raise exception 'Candidato não recebeu bilhete de devolutiva com o motivo';
  end if;
end;
$$;

-- 4) Adiciona 2ª presença, envia nova candidatura -> critérios atendidos = true -> aprovação atribui vínculo tarefeiro
insert into public.frequencias_estudo (turma_id, pessoa_id, data, presente)
values (:'qa_turma_id'::uuid, :'leitor_pessoa_id'::uuid, current_date - 2, true);

set local role authenticated;
select set_config('request.jwt.claim.sub', :'leitor_user_id', true);
select ((public.titular_salvar_candidatura_tarefeiro(
  '{"motivacao":"Nova candidatura após cumprir presenças"}'::jsonb, null, '{}'::uuid[], false, true
)).id)::text as qa_cand_2 \gset
reset role;

select set_config('qa.cand_2', :'qa_cand_2', true);

do $$
begin
  if (select criterios_atendidos from public.candidaturas_tarefeiro where id = current_setting('qa.cand_2')::uuid) is not true then
    raise exception 'Segunda candidatura deveria atender aos critérios objetivos';
  end if;
end;
$$;

set local role authenticated;
select set_config('request.jwt.claim.sub', :'presidente_user_id', true);
select public.diretoria_tramitar_candidatura_tarefeiro(current_setting('qa.cand_2')::uuid, 'aprovada', 'Critérios cumpridos e aprovado em reunião.');
reset role;

do $$
begin
  if not exists (
    select 1 from public.pessoa_vinculos
    where pessoa_id = current_setting('qa.leitor_pessoa_id')::uuid and vinculo = 'tarefeiro'
  ) then
    raise exception 'Aprovação não concedeu vínculo tarefeiro';
  end if;
end;
$$;

-- 5) anon lê geef_regras_tarefeiro e normas ativas, mas é bloqueado nas candidaturas/RPCs
set local role anon;
do $$
declare v_denied boolean := false;
begin
  if not exists (select 1 from public.geef_regras_tarefeiro where id is true) then
    raise exception 'anon não conseguiu ler regras públicas';
  end if;
  if not exists (select 1 from public.departamento_normas where ativo is true) then
    raise exception 'anon não conseguiu ler normas ativas';
  end if;
  begin
    perform public.titular_salvar_candidatura_tarefeiro('{}'::jsonb, null, '{}'::uuid[], false, false);
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'anon executou titular_salvar_candidatura_tarefeiro'; end if;
  v_denied := false;
  begin
    perform public.registrar_solicitacao_voluntariado('X', 'x@y.com', null, null, '{}'::uuid[], true);
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'anon ainda conseguiu executar registrar_solicitacao_voluntariado'; end if;
end;
$$;
reset role;

rollback;
\echo 'Jornada interna guiada, apuração de estudos, prazo 60d, sindicância, bilhete de negativa e estatuto público validados.'
