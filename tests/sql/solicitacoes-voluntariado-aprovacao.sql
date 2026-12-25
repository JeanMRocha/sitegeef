\set ON_ERROR_STOP on
begin;

select id::text as presidente_user_id from auth.users where email = 'qa-presidente@geef.local' \gset
select id::text as tesoureiro_user_id from auth.users where email = 'qa-tesoureiro@geef.local' \gset
select id::text as tarefeiro_user_id from auth.users where email = 'qa-tarefeiro@geef.local' \gset
select id::text as atendimento_dept_id from public.departamentos where nome = 'Atendimento Espiritual' \gset

-- 1) Pessoa anônima envia manifestação de interesse (NÃO cria conta nem pessoa nem vínculo tarefeiro)
set local role anon;
select (public.registrar_solicitacao_voluntariado(
  'Visitante Interessado QA',
  'interessado-qa@geef.local',
  :'atendimento_dept_id'::uuid,
  'Quintas 18h30–20h30',
  '{}'::uuid[],
  true
))::text as qa_sol_id \gset
reset role;

select set_config('qa.sol_id', :'qa_sol_id', true);

do $$
begin
  if exists (select 1 from public.pessoas where lower(email) = 'interessado-qa@geef.local') then
    raise exception 'Manifestação pública não deve criar registro em pessoas';
  end if;
  if exists (select 1 from auth.users where lower(email) = 'interessado-qa@geef.local') then
    raise exception 'Manifestação pública não deve criar conta em auth.users';
  end if;
  if (select status from public.solicitacoes_voluntariado where id = current_setting('qa.sol_id')::uuid) <> 'pendente' then
    raise exception 'Solicitação deve iniciar com status pendente';
  end if;
end;
$$;

-- 2) Tarefeiro, Tesoureiro e anon são bloqueados para ler ou aprovar solicitações
set local role authenticated;
select set_config('request.jwt.claim.sub', :'tarefeiro_user_id', true);
do $$
declare v_rows integer; v_denied boolean := false;
begin
  select count(*) into v_rows from public.solicitacoes_voluntariado;
  if v_rows <> 0 then raise exception 'Tarefeiro conseguiu ler solicitacoes_voluntariado'; end if;
  begin
    perform public.diretoria_aprovar_solicitacao_voluntariado(current_setting('qa.sol_id')::uuid);
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'Tarefeiro conseguiu aprovar solicitação'; end if;
end;
$$;
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', :'tesoureiro_user_id', true);
do $$
declare v_rows integer; v_denied boolean := false;
begin
  select count(*) into v_rows from public.solicitacoes_voluntariado;
  if v_rows <> 0 then raise exception 'Tesoureiro conseguiu ler solicitacoes_voluntariado'; end if;
  begin
    perform public.diretoria_aprovar_solicitacao_voluntariado(current_setting('qa.sol_id')::uuid);
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'Tesoureiro conseguiu aprovar solicitação'; end if;
end;
$$;
reset role;

set local role anon;
do $$
declare v_denied boolean := false;
begin
  begin
    perform public.diretoria_aprovar_solicitacao_voluntariado(current_setting('qa.sol_id')::uuid);
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'anon executou diretoria_aprovar_solicitacao_voluntariado'; end if;
end;
$$;
reset role;

-- 3) Presidente aprova solicitação -> cria allowlist, pessoa, vínculo tarefeiro e consentimento LGPD
set local role authenticated;
select set_config('request.jwt.claim.sub', :'presidente_user_id', true);
select (public.diretoria_aprovar_solicitacao_voluntariado(
  current_setting('qa.sol_id')::uuid,
  'Aprovado em reunião da diretoria QA'
))::text as qa_pessoa_id \gset
reset role;

select set_config('qa.pessoa_id', :'qa_pessoa_id', true);

do $$
begin
  if not exists (
    select 1 from public.pessoa_vinculos
    where pessoa_id = current_setting('qa.pessoa_id')::uuid and vinculo = 'tarefeiro'
  ) then
    raise exception 'Aprovação da Presidência não criou vínculo tarefeiro';
  end if;
  if (select status from public.solicitacoes_voluntariado where id = current_setting('qa.sol_id')::uuid) <> 'aprovada' then
    raise exception 'Solicitação não foi atualizada para aprovada';
  end if;
end;
$$;

rollback;
\echo 'Fluxo de manifestação pública + aprovação exclusiva da Presidência/Diretoria validado.'
