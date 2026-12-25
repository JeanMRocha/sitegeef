\set ON_ERROR_STOP on
begin;

select id::text as reader_user_id from auth.users where email = 'fixture-leitura@geef.local' \gset
select gen_random_uuid()::text as qa_type_id \gset
select gen_random_uuid()::text as qa_permitted_person_id \gset
select gen_random_uuid()::text as qa_overdue_person_id \gset
select gen_random_uuid()::text as qa_association_person_id \gset
select gen_random_uuid()::text as qa_optout_person_id \gset
select gen_random_uuid()::text as qa_permitted_allowlist_id \gset
select gen_random_uuid()::text as qa_overdue_allowlist_id \gset
select gen_random_uuid()::text as qa_association_allowlist_id \gset
select gen_random_uuid()::text as qa_optout_allowlist_id \gset
select gen_random_uuid()::text as qa_due_book_id \gset
select gen_random_uuid()::text as qa_overdue_book_id \gset
select gen_random_uuid()::text as qa_optout_book_id \gset
select gen_random_uuid()::text as qa_due_work_id \gset
select gen_random_uuid()::text as qa_overdue_work_id \gset
select gen_random_uuid()::text as qa_optout_work_id \gset
select gen_random_uuid()::text as qa_due_copy_id \gset
select gen_random_uuid()::text as qa_overdue_copy_id \gset
select gen_random_uuid()::text as qa_optout_copy_id \gset
select gen_random_uuid()::text as qa_due_loan_id \gset
select gen_random_uuid()::text as qa_overdue_loan_id \gset
select gen_random_uuid()::text as qa_optout_loan_id \gset

insert into public.pessoas_allowlist (id, nome, email, ativo) values
  (:'qa_permitted_allowlist_id', 'Pessoa QA lembrete prazo', 'lembrete-prazo@qa.geef.local', true),
  (:'qa_overdue_allowlist_id', 'Pessoa QA lembrete atraso', 'lembrete-atraso@qa.geef.local', true),
  (:'qa_association_allowlist_id', 'Pessoa QA lembrete associação', 'lembrete-associacao@qa.geef.local', true),
  (:'qa_optout_allowlist_id', 'Pessoa QA sem consentimento', 'lembrete-optout@qa.geef.local', true);
insert into public.pessoas (id, nome, email, status, allowlist_id, autoriza_notificacao) values
  (:'qa_permitted_person_id', 'Pessoa QA lembrete prazo', 'lembrete-prazo@qa.geef.local', 'ativo', :'qa_permitted_allowlist_id', true),
  (:'qa_overdue_person_id', 'Pessoa QA lembrete atraso', 'lembrete-atraso@qa.geef.local', 'ativo', :'qa_overdue_allowlist_id', true),
  (:'qa_association_person_id', 'Pessoa QA lembrete associação', 'lembrete-associacao@qa.geef.local', 'ativo', :'qa_association_allowlist_id', true),
  (:'qa_optout_person_id', 'Pessoa QA sem consentimento', 'lembrete-optout@qa.geef.local', 'ativo', :'qa_optout_allowlist_id', false);

insert into public.biblioteca_tipos_associacao (id, nome) values (:'qa_type_id', 'Tipo QA lembrete');
insert into public.biblioteca_associacoes (pessoa_id, tipo_associacao_id, status, inicio_em, fim_em)
values (:'qa_association_person_id', :'qa_type_id', 'ativo', current_date - 10, current_date + 2);

insert into public.catalogo_livros (id, titulo, categoria, ativo) values
  (:'qa_due_book_id', 'Obra QA lembrete próximo', 'QA', true),
  (:'qa_overdue_book_id', 'Obra QA lembrete atraso', 'QA', true),
  (:'qa_optout_book_id', 'Obra QA lembrete sem consentimento', 'QA', true);
insert into public.obras (id, livro_id, titulo, ativo) values
  (:'qa_due_work_id', :'qa_due_book_id', 'Obra QA lembrete próximo', true),
  (:'qa_overdue_work_id', :'qa_overdue_book_id', 'Obra QA lembrete atraso', true),
  (:'qa_optout_work_id', :'qa_optout_book_id', 'Obra QA lembrete sem consentimento', true);
insert into public.exemplares (id, obra_id, codigo, situacao) values
  (:'qa_due_copy_id', :'qa_due_work_id', 'QA-LEMBRETE-PRAZO', 'emprestado'),
  (:'qa_overdue_copy_id', :'qa_overdue_work_id', 'QA-LEMBRETE-ATRASO', 'emprestado'),
  (:'qa_optout_copy_id', :'qa_optout_work_id', 'QA-LEMBRETE-OPTOUT', 'emprestado');
insert into public.emprestimos (id, exemplar_id, pessoa_id, data_retirada, prazo_devolucao, status) values
  (:'qa_due_loan_id', :'qa_due_copy_id', :'qa_permitted_person_id', current_date - 10, current_date + 1, 'em_aberto'),
  (:'qa_overdue_loan_id', :'qa_overdue_copy_id', :'qa_overdue_person_id', current_date - 10, current_date - 1, 'em_aberto'),
  (:'qa_optout_loan_id', :'qa_optout_copy_id', :'qa_optout_person_id', current_date - 10, current_date + 1, 'em_aberto');

set local role service_role;
select set_config('request.jwt.claim.role', 'service_role', true);
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
do $$
begin
  if public.biblioteca_gerar_lembretes_email() <> 0 then
    raise exception 'Lembretes foram gerados quando a configuração estava desativada.';
  end if;
end;
$$;
reset role;

update public.biblioteca_configuracoes
set lembretes_email_ativos = true,
    lembrete_emprestimo_dias_antecedencia = 2,
    lembrete_associacao_dias_antecedencia = 3
where id is true;
select set_config('qa.optout_person_id', :'qa_optout_person_id', true);
select set_config('qa.due_loan_id', :'qa_due_loan_id', true);

set local role authenticated;
select set_config('request.jwt.claim.sub', :'reader_user_id', true);
select set_config('request.jwt.claims', '{"sub":"' || :'reader_user_id' || '","app_metadata":{"perfil":"leitor"}}', true);
do $$
begin
  if has_function_privilege('authenticated', 'public.biblioteca_gerar_lembretes_email()', 'EXECUTE') then
    raise exception 'A função de geração de lembretes foi exposta a usuários autenticados.';
  end if;
  if has_table_privilege('authenticated', 'public.biblioteca_lembretes_email', 'SELECT') then
    raise exception 'Usuários autenticados consultam diretamente a trilha de lembretes.';
  end if;
  begin
    perform public.biblioteca_gerar_lembretes_email();
    raise exception 'A sessão de leitor executou a geração de lembretes.';
  exception when insufficient_privilege then
    null;
  end;
end;
$$;
reset role;

set local role service_role;
select set_config('request.jwt.claim.role', 'service_role', true);
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select set_config('qa.generated_first', public.biblioteca_gerar_lembretes_email()::text, true);
select set_config('qa.generated_second', public.biblioteca_gerar_lembretes_email()::text, true);
do $$
begin
  if current_setting('qa.generated_first') <> '3' then
    raise exception 'Esperados três lembretes autorizados (prazo, atraso e associação), obtido %.', current_setting('qa.generated_first');
  end if;
  if current_setting('qa.generated_second') <> '0' then
    raise exception 'A segunda execução duplicou lembretes: %.', current_setting('qa.generated_second');
  end if;
  if (select count(*) from public.notificacoes where modulo_origem = 'biblioteca' and canal = 'email') <> 3 then
    raise exception 'A fila deve conter exatamente três notificações autorizadas.';
  end if;
  if exists (select 1 from public.notificacoes where pessoa_id = current_setting('qa.optout_person_id', true)::uuid) then
    raise exception 'Uma pessoa sem autorização recebeu notificação de e-mail.';
  end if;
end;
$$;

update public.emprestimos set prazo_devolucao = current_date + 10 where id = :'qa_due_loan_id';
update public.pessoas set autoriza_notificacao = false where id = :'qa_association_person_id';
select public.biblioteca_gerar_lembretes_email();
do $$
begin
  if not exists (
    select 1 from public.notificacoes notificacao
    join public.biblioteca_lembretes_email lembrete on lembrete.notificacao_id = notificacao.id
    where lembrete.emprestimo_id = current_setting('qa.due_loan_id', true)::uuid and notificacao.status = 'cancelado'
  ) then
    raise exception 'Lembrete pendente ficou ativo depois que o empréstimo foi renovado.';
  end if;
  if not exists (
    select 1 from public.notificacoes notificacao
    join public.biblioteca_lembretes_email lembrete on lembrete.notificacao_id = notificacao.id
    where lembrete.associacao_id is not null and notificacao.status = 'cancelado'
  ) then
    raise exception 'A retirada do consentimento não cancelou o lembrete pendente.';
  end if;
end;
$$;
update public.biblioteca_configuracoes set lembretes_email_ativos = false where id is true;
select public.biblioteca_gerar_lembretes_email();
do $$
begin
  if exists (select 1 from public.notificacoes where modulo_origem = 'biblioteca' and status = 'pendente') then
    raise exception 'Desativar lembretes deixou e-mails da Biblioteca pendentes.';
  end if;
end;
$$;
reset role;

rollback;
\echo Lembretes idempotentes de prazo, atraso e associação; consentimento, renovação e privilégio do dispatcher aprovados.
