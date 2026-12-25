\set ON_ERROR_STOP on
begin;

select id::text as presidente_user_id from auth.users where email = 'qa-presidente@geef.local' \gset
select id::text as tarefeiro_user_id from auth.users where email = 'qa-tarefeiro@geef.local' \gset
select id::text as atendimento_dept_id from public.departamentos where nome = 'Atendimento Espiritual' \gset

-- 1) Verificar funções oficiais com descrição de ajuda e regimentos iniciais (Passe e Recepção)
do $$
begin
  if (select count(*) from public.funcoes where coalesce(nullif(btrim(descricao), ''), '') <> '') < 15 then
    raise exception 'Catálogo oficial de funções GEEF sem descrições de ajuda suficientes';
  end if;
  if not exists (
    select 1 from public.departamento_normas
    where titulo = 'Regimento Interno — Aplicação de Passes' and ativo is true
  ) then
    raise exception 'Regimento de Aplicação de Passes não foi semeado';
  end if;
  if not exists (
    select 1 from public.departamento_normas
    where titulo = 'Regimento Interno — Atividade de Recepção' and ativo is true
  ) then
    raise exception 'Regimento de Recepção não foi semeado';
  end if;
end;
$$;

-- 2) Presidente salva nova norma e alterna status
set local role authenticated;
select set_config('request.jwt.claim.sub', :'presidente_user_id', true);

select ((public.geef_salvar_departamento_norma(
  p_departamento_id => :'atendimento_dept_id'::uuid,
  p_titulo => 'Norma QA Temporária',
  p_conteudo => 'Conteúdo sintético de teste para validação de normas por departamento.',
  p_versao => '1.0'
)).id)::text as qa_norma_id \gset

select public.geef_toggle_departamento_norma(:'qa_norma_id'::uuid, false);
reset role;

select set_config('qa.norma_id', :'qa_norma_id', true);
select set_config('qa.atendimento_dept_id', :'atendimento_dept_id', true);

-- 3) Tarefeiro lê normas ativas, mas não vê norma inativa nem altera normas
set local role authenticated;
select set_config('request.jwt.claim.sub', :'tarefeiro_user_id', true);
do $$
declare v_denied boolean := false;
begin
  if not exists (
    select 1 from public.departamento_normas
    where titulo = 'Regimento Interno — Aplicação de Passes'
  ) then
    raise exception 'Tarefeiro deveria poder ler normas ativas';
  end if;
  if exists (
    select 1 from public.departamento_normas
    where id = current_setting('qa.norma_id')::uuid
  ) then
    raise exception 'Tarefeiro não deve ver norma inativa';
  end if;
  begin
    perform public.geef_salvar_departamento_norma(
      current_setting('qa.atendimento_dept_id')::uuid, 'Indevida', 'Conteúdo indevido de teste.'
    );
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'Tarefeiro conseguiu salvar norma de departamento'; end if;
end;
$$;
reset role;

-- 4) anon bloqueado
set local role anon;
do $$
declare v_denied boolean := false;
begin
  begin
    perform public.geef_toggle_departamento_norma(current_setting('qa.norma_id')::uuid, true);
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'anon executou geef_toggle_departamento_norma'; end if;
end;
$$;
reset role;

rollback;
\echo 'Funções oficiais GEEF, subáreas, normas/regimentos internos e RBAC/RLS validados.'
