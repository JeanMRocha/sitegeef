\set ON_ERROR_STOP on
begin;

select id::text as biblioteca_user_id from auth.users where email = 'fixture-biblioteca@geef.local' \gset
select gen_random_uuid()::text as qa_person_id \gset
select gen_random_uuid()::text as qa_allowlist_id \gset
select gen_random_uuid()::text as qa_book_id \gset
select gen_random_uuid()::text as qa_work_id \gset
select gen_random_uuid()::text as qa_copy_id \gset

insert into public.pessoas_allowlist (id, nome, email, ativo)
values (:'qa_allowlist_id', 'Pessoa QA calendário', 'calendario@qa.geef.local', true);
insert into public.pessoas (id, nome, email, status, allowlist_id)
values (:'qa_person_id', 'Pessoa QA calendário', 'calendario@qa.geef.local', 'ativo', :'qa_allowlist_id');
insert into public.catalogo_livros (id, titulo, categoria, ativo)
values (:'qa_book_id', 'Obra QA calendário', 'QA', true);
insert into public.obras (id, livro_id, titulo, ativo)
values (:'qa_work_id', :'qa_book_id', 'Obra QA calendário', true);
insert into public.exemplares (id, obra_id, codigo, situacao)
values (:'qa_copy_id', :'qa_work_id', 'QA-CALENDARIO-001', 'disponivel');

set local role authenticated;
select set_config('request.jwt.claim.sub', :'biblioteca_user_id', true);
select set_config('request.jwt.claims', '{"sub":"' || :'biblioteca_user_id' || '","app_metadata":{"pode_biblioteca":true}}', true);
insert into public.biblioteca_datas_fechadas (data, motivo)
values (current_date + 3, 'Fechamento de QA'), (current_date + 4, 'Sequência fechada'), (current_date + 6, 'Fechamento de renovação');
select set_config('qa.suggested_due_date', public.library_calculate_due_date(current_date, 3)::text, true);
select set_config('qa.actual_due_date', (public.library_create_loan(:'qa_copy_id', :'qa_person_id', current_date + 3, current_date)).prazo_devolucao::text, true);
select set_config('qa.renewed_due_date', (public.library_renew_loan((select id from public.emprestimos where exemplar_id = :'qa_copy_id'::uuid), current_date + 6, 'QA calendário')).prazo_devolucao::text, true);

do $$
begin
  if current_setting('qa.suggested_due_date')::date <> current_date + 5 then
    raise exception 'A sugestão não avançou sobre datas fechadas consecutivas.';
  end if;
  if current_setting('qa.actual_due_date')::date <> current_date + 5 then
    raise exception 'A criação do empréstimo não ajustou um vencimento fechado.';
  end if;
  if current_setting('qa.renewed_due_date')::date <> current_date + 7 then
    raise exception 'A renovação não ajustou o novo vencimento fechado.';
  end if;
end;
$$;

select set_config('request.jwt.claim.sub', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', true);
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","app_metadata":{"pode_livraria":true}}', true);
do $$
begin
  if exists (select 1 from public.biblioteca_datas_fechadas where data = current_date + 3) then
    raise exception 'A Livraria leu o calendário privado da Biblioteca.';
  end if;
  begin
    insert into public.biblioteca_datas_fechadas (data, motivo) values (current_date + 5, 'Acesso negado');
    raise exception 'A Livraria cadastrou fechamento da Biblioteca.';
  exception when insufficient_privilege then
    null;
  end;
  begin
    perform public.library_calculate_due_date(current_date, 3);
    raise exception 'A Livraria executou a regra de calendário da Biblioteca.';
  exception when insufficient_privilege then
    null;
  end;
end;
$$;

rollback;
\echo Calendário de fechamentos, ajuste de vencimento, RPC e isolamento RLS aprovados.
