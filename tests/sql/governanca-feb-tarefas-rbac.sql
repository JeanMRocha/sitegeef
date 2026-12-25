\set ON_ERROR_STOP on
begin;

select id::text as admin_user_id from auth.users where email = 'qa-admin@geef.local' \gset
select id::text as presidente_user_id from auth.users where email = 'qa-presidente@geef.local' \gset
select id::text as tesoureiro_user_id from auth.users where email = 'qa-tesoureiro@geef.local' \gset
select id::text as tarefeiro_user_id from auth.users where email = 'qa-tarefeiro@geef.local' \gset
select id::text as tarefeiro2_user_id from auth.users where email = 'qa-tarefeiro2@geef.local' \gset

select pessoa_id::text as tarefeiro_pessoa_id from public.usuarios_sistema where id = :'tarefeiro_user_id'::uuid \gset
select id::text as familia_dept_id from public.departamentos where codigo_feb = 'FEB-FAM' \gset

-- 1) Verificar que os departamentos base FEB existem (incluindo Família opcional inicialmente inativo).
do $$
declare v_count integer;
begin
  select count(*) into v_count from public.departamentos where base_feb is true;
  if v_count < 16 then
    raise exception 'Esperado ao menos 16 departamentos base FEB, encontrado %', v_count;
  end if;
end;
$$;

-- 2) Presidente ativa departamento Família e cria função com responsável.
set local role authenticated;
select set_config('request.jwt.claim.sub', :'presidente_user_id', true);

select public.geef_toggle_departamento_ativo(:'familia_dept_id'::uuid, true);
select ((public.geef_salvar_departamento_funcao(
  p_departamento_id => :'familia_dept_id'::uuid,
  p_nome => 'Coordenação de Evangelho no Lar QA',
  p_descricao => 'Apoio às famílias QA',
  p_responsavel_id => :'tarefeiro_pessoa_id'::uuid
)).id)::text as qa_funcao_id \gset

-- 3) Presidente cria tarefa para tarefeiro 1.
select ((public.presidente_criar_tarefa(
  p_titulo => 'Organizar acolhimento QA',
  p_atribuida_para_pessoa_id => :'tarefeiro_pessoa_id'::uuid,
  p_descricao => 'Tarefa atribuída pela Presidência',
  p_departamento_id => :'familia_dept_id'::uuid,
  p_departamento_funcao_id => :'qa_funcao_id'::uuid,
  p_prioridade => 'alta',
  p_prazo => current_date + 7
)).id)::text as qa_tarefa_id \gset
reset role;

select set_config('qa.tarefa_id', :'qa_tarefa_id', true);
select set_config('qa.familia_dept_id', :'familia_dept_id', true);
select set_config('qa.tarefeiro_pessoa_id', :'tarefeiro_pessoa_id', true);

-- 4) Tarefeiro 1 visualiza e conclui sua tarefa, mas não gerencia departamentos nem cria tarefas.
set local role authenticated;
select set_config('request.jwt.claim.sub', :'tarefeiro_user_id', true);
do $$
declare v_denied boolean := false;
begin
  if not exists (select 1 from public.tarefas_institucionais where id = current_setting('qa.tarefa_id')::uuid) then
    raise exception 'Tarefeiro 1 não conseguiu ler sua própria tarefa';
  end if;
  begin
    perform public.geef_toggle_departamento_ativo(current_setting('qa.familia_dept_id')::uuid, false);
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'Tarefeiro 1 conseguiu desativar departamento FEB'; end if;
  v_denied := false;
  begin
    perform public.presidente_criar_tarefa('Indevida', current_setting('qa.tarefeiro_pessoa_id')::uuid);
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'Tarefeiro 1 conseguiu criar tarefa'; end if;
end;
$$;
select public.tarefeiro_atualizar_status_tarefa(:'qa_tarefa_id'::uuid, 'concluida');
reset role;

-- 5) Tarefeiro 2 não visualiza nem altera a tarefa de Tarefeiro 1.
set local role authenticated;
select set_config('request.jwt.claim.sub', :'tarefeiro2_user_id', true);
do $$
declare v_denied boolean := false;
begin
  if exists (select 1 from public.tarefas_institucionais where id = current_setting('qa.tarefa_id')::uuid) then
    raise exception 'Tarefeiro 2 visualizou tarefa de outro tarefeiro';
  end if;
  begin
    perform public.tarefeiro_atualizar_status_tarefa(current_setting('qa.tarefa_id')::uuid, 'em_andamento');
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'Tarefeiro 2 alterou tarefa de outro tarefeiro'; end if;
end;
$$;
reset role;

-- 6) Tesoureiro tem acesso financeiro, mas não atribui tarefas nem desativa departamentos.
set local role authenticated;
select set_config('request.jwt.claim.sub', :'tesoureiro_user_id', true);
do $$
declare v_denied boolean := false;
begin
  if not public.can_access_finance_module() then
    raise exception 'Tesoureiro deveria ter acesso ao módulo Financeiro';
  end if;
  begin
    perform public.presidente_criar_tarefa('Indevida Tesoureiro', current_setting('qa.tarefeiro_pessoa_id')::uuid);
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'Tesoureiro conseguiu criar tarefa'; end if;
  v_denied := false;
  begin
    perform public.geef_toggle_departamento_ativo(current_setting('qa.familia_dept_id')::uuid, false);
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'Tesoureiro conseguiu alterar departamento FEB'; end if;
end;
$$;
reset role;

-- 7) Administrador tem acesso total (financeiro, departamentos e tarefas).
set local role authenticated;
select set_config('request.jwt.claim.sub', :'admin_user_id', true);
do $$
begin
  if not public.can_access_finance_module()
    or not public.has_system_permission('pode_gerenciar_tarefas')
    or not public.has_system_permission('pode_gerenciar_departamentos') then
    raise exception 'Administrador não possui acesso total esperado';
  end if;
end;
$$;
reset role;

-- 8) anon bloqueado.
set local role anon;
do $$
declare v_denied boolean := false;
begin
  begin
    perform public.presidente_criar_tarefa('Indevida Anon', current_setting('qa.tarefeiro_pessoa_id')::uuid);
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'anon executou presidente_criar_tarefa'; end if;
end;
$$;
reset role;

rollback;
\echo 'Governança FEB, funções por departamento, RBAC (admin/presidente/tesoureiro/tarefeiro) e tarefas validados.'
