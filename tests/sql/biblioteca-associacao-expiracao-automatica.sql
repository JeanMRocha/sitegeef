\set ON_ERROR_STOP on
begin;

select id::text as biblioteca_user_id from auth.users where email = 'fixture-biblioteca@geef.local' \gset
select gen_random_uuid()::text as expired_person_id \gset
select gen_random_uuid()::text as active_person_id \gset
select gen_random_uuid()::text as suspended_person_id \gset
select gen_random_uuid()::text as manual_person_id \gset
select gen_random_uuid()::text as expired_allowlist_id \gset
select gen_random_uuid()::text as active_allowlist_id \gset
select gen_random_uuid()::text as suspended_allowlist_id \gset
select gen_random_uuid()::text as manual_allowlist_id \gset
select gen_random_uuid()::text as expired_association_id \gset
select gen_random_uuid()::text as active_association_id \gset
select gen_random_uuid()::text as suspended_association_id \gset
select gen_random_uuid()::text as manual_association_id \gset
select gen_random_uuid()::text as qa_type_id \gset

insert into public.biblioteca_tipos_associacao (id, nome, vigencia_padrao_dias)
values (:'qa_type_id', 'Tipo QA renovação automática', 14);

insert into public.pessoas_allowlist (id, nome, email, ativo) values
  (:'expired_allowlist_id', 'Pessoa QA associação vencida', 'associacao-vencida@qa.geef.local', true),
  (:'active_allowlist_id', 'Pessoa QA associação vigente', 'associacao-vigente@qa.geef.local', true),
  (:'suspended_allowlist_id', 'Pessoa QA associação suspensa', 'associacao-suspensa@qa.geef.local', true),
  (:'manual_allowlist_id', 'Pessoa QA associação encerrada manualmente', 'associacao-manual@qa.geef.local', true);
insert into public.pessoas (id, nome, email, status, allowlist_id) values
  (:'expired_person_id', 'Pessoa QA associação vencida', 'associacao-vencida@qa.geef.local', 'ativo', :'expired_allowlist_id'),
  (:'active_person_id', 'Pessoa QA associação vigente', 'associacao-vigente@qa.geef.local', 'ativo', :'active_allowlist_id'),
  (:'suspended_person_id', 'Pessoa QA associação suspensa', 'associacao-suspensa@qa.geef.local', 'ativo', :'suspended_allowlist_id'),
  (:'manual_person_id', 'Pessoa QA associação encerrada manualmente', 'associacao-manual@qa.geef.local', 'ativo', :'manual_allowlist_id');
insert into public.biblioteca_associacoes (id, pessoa_id, status, inicio_em, fim_em) values
  (:'expired_association_id', :'expired_person_id', 'ativo', current_date - 30, current_date - 1),
  (:'active_association_id', :'active_person_id', 'ativo', current_date - 5, current_date),
  (:'suspended_association_id', :'suspended_person_id', 'suspenso', current_date - 30, current_date - 1),
  (:'manual_association_id', :'manual_person_id', 'encerrado', current_date - 30, null);
select set_config('test.expired_association_id', :'expired_association_id', true);
select set_config('test.active_association_id', :'active_association_id', true);
select set_config('test.suspended_association_id', :'suspended_association_id', true);
select set_config('test.manual_association_id', :'manual_association_id', true);
select set_config('test.qa_type_id', :'qa_type_id', true);

set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated"}', true);
do $$
begin
  if has_function_privilege('authenticated', 'public.biblioteca_encerrar_associacoes_vencidas()', 'EXECUTE') then
    raise exception 'Usuário autenticado recebeu execução do encerramento automático.';
  end if;
  begin
    perform public.biblioteca_encerrar_associacoes_vencidas();
    raise exception 'Usuário autenticado encerrou associações vencidas.';
  exception when insufficient_privilege then
    null;
  end;
end;
$$;
reset role;

set local role service_role;
select set_config('request.jwt.claim.role', 'service_role', true);
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
do $$
begin
  if public.biblioteca_encerrar_associacoes_vencidas() <> 1 then
    raise exception 'Apenas a associação ativa cuja data final passou deveria encerrar.';
  end if;
  if public.biblioteca_encerrar_associacoes_vencidas() <> 0 then
    raise exception 'A execução repetida encerrou registros novamente.';
  end if;
  if (select status from public.biblioteca_associacoes where id = current_setting('test.expired_association_id')::uuid) <> 'encerrado' then
    raise exception 'A associação vencida não recebeu estado encerrado.';
  end if;
  if (select status from public.biblioteca_associacoes where id = current_setting('test.active_association_id')::uuid) <> 'ativo' then
    raise exception 'A associação vigente foi encerrada antes do último dia inclusivo.';
  end if;
  if (select status from public.biblioteca_associacoes where id = current_setting('test.suspended_association_id')::uuid) <> 'suspenso' then
    raise exception 'O encerramento automático alterou uma associação suspensa.';
  end if;
  if (select count(*) from public.biblioteca_associacao_eventos
      where associacao_id = current_setting('test.expired_association_id')::uuid
        and acao = 'status_alterado' and status_anterior = 'ativo' and status_novo = 'encerrado') <> 1 then
    raise exception 'O encerramento não criou exatamente um evento auditável.';
  end if;
end;
$$;
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', :'biblioteca_user_id', true);
select set_config('request.jwt.claims', '{"sub":"' || :'biblioteca_user_id' || '","app_metadata":{"pode_biblioteca":true}}', true);
do $$
declare
  v_denied boolean := false;
begin
  begin
    perform public.biblioteca_renovar_associacao(
      current_setting('test.manual_association_id')::uuid, current_date, null,
      current_setting('test.qa_type_id')::uuid,
      'Tentativa negada QA'
    );
  exception when check_violation then
    v_denied := true;
  end;
  if not v_denied then
    raise exception 'Associação encerrada sem data final pôde ser renovada como vencida.';
  end if;
end;
$$;
select public.biblioteca_renovar_associacao(
  :'expired_association_id'::uuid, current_date, null, :'qa_type_id'::uuid, 'Renovação de associação vencida QA'
)::text as renewed_association_id \gset
select set_config('test.renewed_association_id', :'renewed_association_id', true);
do $$
begin
  if (select status from public.biblioteca_listar_associacoes_v2(null) where id = current_setting('test.renewed_association_id')::uuid) <> 'ativo'
    or (select fim_em from public.biblioteca_listar_associacoes_v2(null) where id = current_setting('test.renewed_association_id')::uuid) <> current_date + 13 then
    raise exception 'Renovação da associação encerrada não aplicou a vigência padrão do tipo.';
  end if;
  if (select status from public.biblioteca_listar_associacoes_v2(null) where id = current_setting('test.expired_association_id')::uuid) <> 'encerrado' then
    raise exception 'A associação vencida anterior perdeu seu histórico ao renovar.';
  end if;
end;
$$;
reset role;

rollback;
\echo 'Expiração e renovação: data inclusiva, estados protegidos, privilégio, auditoria e vigência padrão por tipo aprovados.'
