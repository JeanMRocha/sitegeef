\set ON_ERROR_STOP on
begin;

select id::text as biblioteca_user_id from auth.users where email = 'fixture-biblioteca@geef.local' \gset
select gen_random_uuid()::text as qa_type_id \gset
select gen_random_uuid()::text as qa_allowlist1_id \gset
select gen_random_uuid()::text as qa_allowlist2_id \gset
select gen_random_uuid()::text as qa_allowlist3_id \gset
select gen_random_uuid()::text as qa_allowlist4_id \gset
select gen_random_uuid()::text as qa_allowlist5_id \gset
select gen_random_uuid()::text as qa_allowlist6_id \gset
select gen_random_uuid()::text as qa_person1_id \gset
select gen_random_uuid()::text as qa_person2_id \gset
select gen_random_uuid()::text as qa_person3_id \gset
select gen_random_uuid()::text as qa_person4_id \gset
select gen_random_uuid()::text as qa_person5_id \gset
select gen_random_uuid()::text as qa_person6_id \gset

insert into public.biblioteca_tipos_associacao (id, nome) values (:'qa_type_id', 'Tipo QA importação');
insert into public.pessoas_allowlist (id, nome, email, ativo) values
  (:'qa_allowlist1_id', 'Pessoa QA importação', 'importacao-associacao@example.org', true),
  (:'qa_allowlist2_id', 'Pessoa QA ambígua 1', 'email-ambiguo@example.org', true),
  (:'qa_allowlist3_id', 'Pessoa QA ambígua 2', 'email-ambiguo@example.org', true),
  (:'qa_allowlist4_id', 'Pessoa QA inativa', 'pessoa-inativa@example.org', true),
  (:'qa_allowlist5_id', 'Pessoa QA com associação ativa', 'associacao-ativa@example.org', true),
  (:'qa_allowlist6_id', 'Pessoa QA pendente SLiMS', 'pendente-slims@example.org', true);
insert into public.pessoas (id, nome, email, status, allowlist_id) values
  (:'qa_person1_id', 'Pessoa QA importação', 'Importacao-Associacao@example.org', 'ativo', :'qa_allowlist1_id'),
  (:'qa_person2_id', 'Pessoa QA ambígua 1', 'email-ambiguo@example.org', 'ativo', :'qa_allowlist2_id'),
  (:'qa_person3_id', 'Pessoa QA ambígua 2', 'email-ambiguo@example.org', 'ativo', :'qa_allowlist3_id'),
  (:'qa_person4_id', 'Pessoa QA inativa', 'pessoa-inativa@example.org', 'inativo', :'qa_allowlist4_id'),
  (:'qa_person5_id', 'Pessoa QA com associação ativa', 'associacao-ativa@example.org', 'ativo', :'qa_allowlist5_id'),
  (:'qa_person6_id', 'Pessoa QA pendente SLiMS', 'pendente-slims@example.org', 'ativo', :'qa_allowlist6_id');

set local role authenticated;
select set_config('request.jwt.claim.sub', :'biblioteca_user_id', true);
select set_config('request.jwt.claims', '{"sub":"' || :'biblioteca_user_id' || '","app_metadata":{"pode_biblioteca":true}}', true);
select set_config('qa.person1_id', :'qa_person1_id', true);
select set_config('qa.person6_id', :'qa_person6_id', true);
select set_config('qa.type_id', :'qa_type_id', true);
select public.biblioteca_criar_associacao_v2(:'qa_person2_id', current_date, null, null, :'qa_type_id');
select public.biblioteca_criar_associacao_v2(:'qa_person5_id', current_date - 1, null, null, :'qa_type_id');
select set_config('qa.preview', public.biblioteca_importar_associacoes(jsonb_build_array(
  jsonb_build_object('linha', 2, 'email', 'importacao-associacao@example.org', 'inicio_em', current_date::text, 'fim_em', (current_date + 365)::text),
  jsonb_build_object('linha', 3, 'email', 'nao-encontrada@example.org', 'inicio_em', current_date::text, 'fim_em', null),
  jsonb_build_object('linha', 4, 'email', 'email-ambiguo@example.org', 'inicio_em', current_date::text, 'fim_em', null),
  jsonb_build_object('linha', 5, 'email', 'pessoa-inativa@example.org', 'inicio_em', current_date::text, 'fim_em', null),
  jsonb_build_object('linha', 6, 'email', 'associacao-ativa@example.org', 'inicio_em', current_date::text, 'fim_em', null),
  jsonb_build_object('linha', 7, 'email', 'IMPORTACAO-ASSOCIACAO@example.org', 'inicio_em', current_date::text, 'fim_em', (current_date + 365)::text),
  jsonb_build_object('linha', 8, 'email', 'pendente-slims@example.org', 'inicio_em', current_date::text, 'fim_em', (current_date + 365)::text, 'status_associacao', 'suspenso')
), :'qa_type_id', false)::text, true);
reset role;
do $$
begin
  if current_setting('qa.preview')::jsonb->>'importaveis' <> '2'
    or current_setting('qa.preview')::jsonb->>'email_duplicado_arquivo' <> '1'
    or current_setting('qa.preview')::jsonb->>'pessoa_nao_encontrada' <> '1'
    or current_setting('qa.preview')::jsonb->>'pessoa_ambigua' <> '1'
    or current_setting('qa.preview')::jsonb->>'pessoa_inativa' <> '1'
    or current_setting('qa.preview')::jsonb->>'com_associacao_ativa' <> '1' then
    raise exception 'A prévia não classificou corretamente correspondências e conflitos.';
  end if;
  if current_setting('qa.preview') like '%importacao-associacao@example.org%' then
    raise exception 'A resposta da prévia expôs endereços pessoais.';
  end if;
  if exists (select 1 from public.biblioteca_associacoes where pessoa_id = current_setting('qa.person1_id', true)::uuid) then
    raise exception 'A prévia alterou associações.';
  end if;
end;
$$;
set local role authenticated;
select set_config('qa.import', public.biblioteca_importar_associacoes(jsonb_build_array(
  jsonb_build_object('linha', 2, 'email', 'importacao-associacao@example.org', 'inicio_em', current_date::text, 'fim_em', (current_date + 365)::text),
  jsonb_build_object('linha', 3, 'email', 'nao-encontrada@example.org', 'inicio_em', current_date::text, 'fim_em', null),
  jsonb_build_object('linha', 4, 'email', 'pendente-slims@example.org', 'inicio_em', current_date::text, 'fim_em', (current_date + 365)::text, 'status_associacao', 'suspenso')
), :'qa_type_id', true)::text, true);
select set_config('qa.repeat', public.biblioteca_importar_associacoes(jsonb_build_array(
  jsonb_build_object('linha', 2, 'email', 'IMPORTACAO-ASSOCIACAO@example.org', 'inicio_em', current_date::text, 'fim_em', (current_date + 365)::text),
  jsonb_build_object('linha', 3, 'email', 'PENDENTE-SLIMS@example.org', 'inicio_em', current_date::text, 'fim_em', (current_date + 365)::text, 'status_associacao', 'suspenso')
), :'qa_type_id', true)::text, true);
reset role;
do $$
begin
  if current_setting('qa.import')::jsonb->>'importadas' <> '2'
    or current_setting('qa.import')::jsonb->>'pessoa_nao_encontrada' <> '1' then
    raise exception 'A importação não criou somente a pessoa correspondente.';
  end if;
  if current_setting('qa.repeat')::jsonb->>'ja_existentes' <> '2' then
    raise exception 'A repetição do arquivo não foi idempotente.';
  end if;
  if (select count(*) from public.biblioteca_associacoes where pessoa_id = current_setting('qa.person1_id')::uuid) <> 1 then
    raise exception 'A importação repetida duplicou a associação.';
  end if;
  if (select count(*) from public.biblioteca_associacoes where pessoa_id = current_setting('qa.person6_id')::uuid and status = 'suspenso') <> 1 then
    raise exception 'Pending Membership do SLiMS não foi importada como associação suspensa.';
  end if;
  if exists (select 1 from public.biblioteca_associacoes where pessoa_id = current_setting('qa.person6_id')::uuid and status = 'ativo') then
    raise exception 'Pending Membership do SLiMS recebeu elegibilidade de circulação.';
  end if;
  if not exists (
    select 1 from public.biblioteca_associacoes associacao
    join public.biblioteca_associacao_eventos evento on evento.associacao_id = associacao.id
    where associacao.pessoa_id = current_setting('qa.person1_id')::uuid
      and associacao.tipo_associacao_id = current_setting('qa.type_id')::uuid
      and associacao.codigo_cartao like 'GEEF-BIB-%' and evento.acao = 'criada'
  ) then raise exception 'A importação não gerou carteirinha e evento de auditoria.'; end if;
end;
$$;

do $$
begin
  if has_function_privilege('anon', 'public.biblioteca_importar_associacoes(jsonb,uuid,boolean)', 'EXECUTE') then
    raise exception 'Anônimo recebeu execução da importação de associados.';
  end if;
end;
$$;
set local role authenticated;
select set_config('request.jwt.claim.sub', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', true);
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","app_metadata":{"pode_livraria":true}}', true);
do $$
begin
  begin
    perform public.biblioteca_importar_associacoes('[]'::jsonb, null, true);
    raise exception 'Perfil Livraria importou associações da Biblioteca.';
  exception when insufficient_privilege then null;
  end;
end;
$$;

rollback;
\echo 'Importação de associados: prévia sem escrita, e-mail único, Pending Membership suspensa, conflitos, idempotência, auditoria, carteirinha e isolamento aprovados.'
