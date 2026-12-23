\set ON_ERROR_STOP on
begin;

select id::text as biblioteca_user_id from auth.users where email = 'fixture-biblioteca@geef.local' \gset
select gen_random_uuid()::text as qa_person_id \gset
select gen_random_uuid()::text as qa_other_person_id \gset
select gen_random_uuid()::text as qa_allowlist_id \gset
select gen_random_uuid()::text as qa_other_allowlist_id \gset
select gen_random_uuid()::text as qa_type_id \gset
select gen_random_uuid()::text as qa_book_id \gset
select gen_random_uuid()::text as qa_work_id \gset
select gen_random_uuid()::text as qa_copy_id \gset

insert into public.pessoas_allowlist (id, nome, email, ativo) values
  (:'qa_allowlist_id', 'Pessoa QA retirada', 'qa-retirada@geef.local', true),
  (:'qa_other_allowlist_id', 'Pessoa QA reserva alheia', 'qa-reserva-alheia@geef.local', true);
insert into public.pessoas (id, nome, email, status, allowlist_id) values
  (:'qa_person_id', 'Pessoa QA retirada', 'qa-retirada@geef.local', 'ativo', :'qa_allowlist_id'),
  (:'qa_other_person_id', 'Pessoa QA reserva alheia', 'qa-reserva-alheia@geef.local', 'ativo', :'qa_other_allowlist_id');
insert into public.biblioteca_tipos_associacao (id, nome) values (:'qa_type_id', 'Tipo QA retirada');
insert into public.biblioteca_associacoes (pessoa_id, tipo_associacao_id, status, inicio_em)
values (:'qa_person_id', :'qa_type_id', 'ativo', current_date);
insert into public.catalogo_livros (id, titulo, categoria, ativo)
values (:'qa_book_id', 'Obra QA retirada de reserva', 'QA', true);
insert into public.obras (id, livro_id, titulo, ativo)
values (:'qa_work_id', :'qa_book_id', 'Obra QA retirada de reserva', true);
insert into public.exemplares (id, obra_id, codigo, situacao)
values (:'qa_copy_id', :'qa_work_id', 'QA-RESERVA-RETIRADA-001', 'disponivel');

set local role authenticated;
select set_config('request.jwt.claim.sub', :'biblioteca_user_id', true);
select set_config('request.jwt.claims', '{"sub":"' || :'biblioteca_user_id' || '","app_metadata":{"pode_biblioteca":true}}', true);
select set_config('qa.person_id', :'qa_person_id', true);
select set_config('qa.other_person_id', :'qa_other_person_id', true);
select set_config('qa.copy_id', :'qa_copy_id', true);
select set_config('qa.reservation_id', (public.library_create_reservation(:'qa_person_id'::uuid, :'qa_work_id'::uuid)).id::text, true);
select public.library_confirm_reservation(current_setting('qa.reservation_id')::uuid, :'qa_copy_id'::uuid);

do $$
declare v_denied boolean := false;
begin
  if (select situacao from public.exemplares where id = current_setting('qa.copy_id')::uuid) <> 'reservado'
    or (select status from public.reservas where id = current_setting('qa.reservation_id')::uuid) <> 'confirmado' then
    raise exception 'A confirmação não vinculou a cópia à reserva.';
  end if;
  begin
    perform public.library_create_loan(
      current_setting('qa.copy_id')::uuid,
      current_setting('qa.other_person_id')::uuid,
      public.library_calculate_due_date(current_date, 1), current_date
    );
  exception when check_violation then v_denied := true;
  end;
  if not v_denied then raise exception 'Outra pessoa retirou uma cópia reservada.'; end if;
end;
$$;

select set_config('qa.loan_id', (
  public.library_create_loan(
    current_setting('qa.copy_id')::uuid,
    current_setting('qa.person_id')::uuid,
    public.library_calculate_due_date(current_date, 1), current_date
  )
).id::text, true);

do $$
begin
  if (select status from public.reservas where id = current_setting('qa.reservation_id')::uuid) <> 'retirado'
    or (select situacao from public.exemplares where id = current_setting('qa.copy_id')::uuid) <> 'emprestado'
    or not exists (select 1 from public.emprestimos where id = current_setting('qa.loan_id')::uuid
      and exemplar_id = current_setting('qa.copy_id')::uuid
      and pessoa_id = current_setting('qa.person_id')::uuid and status = 'em_aberto') then
    raise exception 'A retirada não converteu atomicamente a reserva e o exemplar em empréstimo.';
  end if;
end;
$$;

rollback;
\echo Retirada de reserva confirmada: titular validado, reserva encerrada e exemplar emprestado atomicamente.
