\set ON_ERROR_STOP on
begin;

select id::text as biblioteca_user_id from auth.users where email = 'fixture-biblioteca@geef.local' \gset
select id::text as reader_user_id from auth.users where email = 'fixture-leitura@geef.local' \gset
select gen_random_uuid()::text as qa_person_id \gset
select gen_random_uuid()::text as qa_reader_person_id \gset
select gen_random_uuid()::text as qa_allowlist_id \gset
select gen_random_uuid()::text as qa_reader_allowlist_id \gset
select gen_random_uuid()::text as qa_type_id \gset
select gen_random_uuid()::text as qa_work1_id \gset
select gen_random_uuid()::text as qa_work2_id \gset
select gen_random_uuid()::text as qa_book1_id \gset
select gen_random_uuid()::text as qa_book2_id \gset

insert into public.pessoas_allowlist (id, nome, email, ativo)
values (:'qa_allowlist_id', 'Pessoa QA reserva', 'qa-reserva@geef.local', true);
insert into public.pessoas (id, nome, email, status, allowlist_id)
values (:'qa_person_id', 'Pessoa QA reserva', 'qa-reserva@geef.local', 'ativo', :'qa_allowlist_id');
insert into public.pessoas_allowlist (id, nome, email, ativo)
values (:'qa_reader_allowlist_id', 'Leitor QA reserva', 'qa-leitor-reserva@geef.local', true);
insert into public.pessoas (id, nome, email, status, allowlist_id)
values (:'qa_reader_person_id', 'Leitor QA reserva', 'qa-leitor-reserva@geef.local', 'ativo', :'qa_reader_allowlist_id');
update public.usuarios_sistema set pessoa_id = :'qa_reader_person_id' where id = :'reader_user_id';
insert into public.biblioteca_tipos_associacao (id, nome)
values (:'qa_type_id', 'Tipo QA reservas');
insert into public.biblioteca_associacoes (pessoa_id, tipo_associacao_id, status, inicio_em)
values (:'qa_person_id', :'qa_type_id', 'ativo', current_date),
       (:'qa_reader_person_id', :'qa_type_id', 'ativo', current_date);
insert into public.catalogo_livros (id, titulo, categoria, ativo)
values (:'qa_book1_id', 'Obra QA reserva 1', 'QA', true), (:'qa_book2_id', 'Obra QA reserva 2', 'QA', true);
insert into public.obras (id, livro_id, titulo, ativo)
values (:'qa_work1_id', :'qa_book1_id', 'Obra QA reserva 1', true),
       (:'qa_work2_id', :'qa_book2_id', 'Obra QA reserva 2', true);

set local role authenticated;
select set_config('request.jwt.claim.sub', :'biblioteca_user_id', true);
select set_config('request.jwt.claims', '{"sub":"' || :'biblioteca_user_id' || '","app_metadata":{"pode_biblioteca":true}}', true);
select public.biblioteca_definir_politica_reserva_associacao(:'qa_type_id', true, 1);
select set_config('qa.pessoa_id', :'qa_person_id', true);
select set_config('qa.work1_id', :'qa_work1_id', true);
select set_config('qa.work2_id', :'qa_work2_id', true);
select set_config('qa.type_id', :'qa_type_id', true);
select set_config('qa.admin_reserva_id', (public.library_create_reservation(:'qa_person_id', :'qa_work1_id')).id::text, true);
update public.reservas set status = 'confirmado' where id = current_setting('qa.admin_reserva_id')::uuid;

do $$
begin
  begin
    perform public.library_create_reservation(current_setting('qa.pessoa_id')::uuid, current_setting('qa.work2_id')::uuid);
    raise exception 'O operador ignorou o limite de reservas confirmadas.';
  exception when check_violation then null;
  end;
end;
$$;
update public.reservas set status = 'cancelado' where id = current_setting('qa.admin_reserva_id')::uuid;

select set_config('request.jwt.claim.sub', :'reader_user_id', true);
select set_config('request.jwt.claims', '{"sub":"' || :'reader_user_id' || '","app_metadata":{"perfil":"leitor"}}', true);
select set_config('qa.reader_reserva_id', (public.library_reader_create_reservation(:'qa_work2_id')).id::text, true);

do $$
begin
  begin
    perform public.library_reader_create_reservation(current_setting('qa.work1_id')::uuid);
    raise exception 'O leitor ignorou o limite de reservas ativas.';
  exception when check_violation then null;
  end;
end;
$$;

select set_config('request.jwt.claim.sub', :'biblioteca_user_id', true);
select set_config('request.jwt.claims', '{"sub":"' || :'biblioteca_user_id' || '","app_metadata":{"pode_biblioteca":true}}', true);
select public.biblioteca_definir_politica_reserva_associacao(:'qa_type_id', false, 1);
do $$
begin
  begin
    perform public.library_create_reservation(current_setting('qa.pessoa_id')::uuid, current_setting('qa.work2_id')::uuid);
    raise exception 'Um tipo desabilitado conseguiu criar reservas.';
  exception when check_violation then null;
  end;
  if (select count(*) from public.biblioteca_politica_reserva_eventos where tipo_associacao_id = current_setting('qa.type_id')::uuid) <> 2 then
    raise exception 'Alterações da política de reserva não foram auditadas.';
  end if;
end;
$$;

select set_config('request.jwt.claim.sub', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', true);
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","app_metadata":{"pode_livraria":true}}', true);
do $$
begin
  begin
    perform * from public.biblioteca_listar_politicas_reserva_associacao();
    raise exception 'A Livraria listou regras de reserva privadas.';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.biblioteca_definir_politica_reserva_associacao(current_setting('qa.type_id')::uuid, true, 0);
    raise exception 'A Livraria alterou a política de reserva.';
  exception when insufficient_privilege then null;
  end;
  if exists (select 1 from public.biblioteca_politica_reserva_eventos) then raise exception 'A Livraria leu a auditoria das regras.'; end if;
end;
$$;

rollback;
\echo Regras de reserva por tipo, limite transacional, leitor, auditoria e isolamento RLS aprovados.
