\set ON_ERROR_STOP on
begin;

select id::text as biblioteca_user_id from auth.users where email = 'fixture-biblioteca@geef.local' \gset
select id::text as reader_user_id from auth.users where email = 'fixture-leitura@geef.local' \gset
select gen_random_uuid()::text as qa_book_id \gset
select gen_random_uuid()::text as qa_work_id \gset
select gen_random_uuid()::text as qa_reservation_1 \gset
select gen_random_uuid()::text as qa_reservation_2 \gset
select gen_random_uuid()::text as qa_reservation_3 \gset
select gen_random_uuid()::text as qa_reservation_4 \gset
select substr(replace(gen_random_uuid()::text, '-', ''), 1, 10) as qa_tag \gset

insert into public.catalogo_livros (id, titulo, categoria, ativo)
values (:'qa_book_id', 'Livro QA rodízio', 'QA', true);
insert into public.obras (id, livro_id, titulo, ativo)
values (:'qa_work_id', :'qa_book_id', 'Obra QA rodízio', true);
insert into public.exemplares (obra_id, codigo, situacao)
values (:'qa_work_id', 'RR-' || :'qa_tag' || '-A', 'disponivel'),
       (:'qa_work_id', 'RR-' || :'qa_tag' || '-B', 'disponivel'),
       (:'qa_work_id', 'RR-' || :'qa_tag' || '-C', 'disponivel');
insert into public.reservas (id, obra_id, posicao_fila, status)
values (:'qa_reservation_1', :'qa_work_id', 1, 'aguardando'),
       (:'qa_reservation_2', :'qa_work_id', 2, 'aguardando'),
       (:'qa_reservation_3', :'qa_work_id', 3, 'aguardando'),
       (:'qa_reservation_4', :'qa_work_id', 4, 'aguardando');

set local role authenticated;
select set_config('qa.reservation_1', :'qa_reservation_1', true);
select set_config('request.jwt.claim.sub', :'reader_user_id', true);
select set_config('request.jwt.claims', '{"sub":"' || :'reader_user_id' || '","app_metadata":{"perfil":"leitor"}}', true);
do $$
begin
  begin
    perform public.library_confirm_reservation(current_setting('qa.reservation_1')::uuid, null);
    raise exception 'O leitor confirmou uma reserva administrativa.';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.biblioteca_reserva_rodizio;
    raise exception 'O leitor consultou o cursor privado do rodízio.';
  exception when insufficient_privilege then null;
  end;
end;
$$;
select set_config('request.jwt.claim.sub', :'biblioteca_user_id', true);
select set_config('request.jwt.claims', '{"sub":"' || :'biblioteca_user_id' || '","app_metadata":{"pode_biblioteca":true}}', true);
select set_config('qa.work_id', :'qa_work_id', true);
select set_config('qa.reservation_1', :'qa_reservation_1', true);
select set_config('qa.reservation_2', :'qa_reservation_2', true);
select set_config('qa.reservation_3', :'qa_reservation_3', true);
select set_config('qa.reservation_4', :'qa_reservation_4', true);

select public.library_confirm_reservation(current_setting('qa.reservation_1')::uuid, null);
do $$
declare v_expected text; v_actual text;
begin
  select codigo into v_expected from public.exemplares where obra_id = current_setting('qa.work_id')::uuid order by codigo limit 1;
  select exemplar.codigo into v_actual from public.reservas reserva join public.exemplares exemplar on exemplar.id = reserva.exemplar_id
    where reserva.id = current_setting('qa.reservation_1')::uuid;
  if v_actual is distinct from v_expected then raise exception 'A primeira reserva recebeu %, esperado %.', v_actual, v_expected; end if;
end;
$$;

do $$
declare v_next uuid;
begin
  select id into v_next from public.exemplares where obra_id = current_setting('qa.work_id')::uuid and situacao = 'disponivel' order by codigo desc limit 1;
  begin
    perform public.library_confirm_reservation(current_setting('qa.reservation_2')::uuid, v_next);
    raise exception 'A confirmação aceitou exemplar fora do próximo ponto do rodízio.';
  exception when check_violation then null;
  end;
end;
$$;

select public.library_confirm_reservation(current_setting('qa.reservation_2')::uuid, null);
select public.library_confirm_reservation(current_setting('qa.reservation_3')::uuid, null);

reset role;
update public.exemplares set situacao = 'disponivel'
where obra_id = current_setting('qa.work_id')::uuid
  and id = (select exemplar_id from public.reservas where id = current_setting('qa.reservation_1')::uuid);
set local role authenticated;
select public.library_confirm_reservation(current_setting('qa.reservation_4')::uuid, null);

do $$
declare v_expected text;
begin
  select codigo into v_expected from public.exemplares
  where obra_id = current_setting('qa.work_id')::uuid and id = (select exemplar_id from public.reservas where id = current_setting('qa.reservation_4')::uuid);
  if v_expected not like '%-A' then raise exception 'O rodízio não voltou ao primeiro exemplar após o ciclo: %', v_expected; end if;
end;
$$;

rollback;
\echo Rodízio circular de exemplares, fila FIFO e bloqueio de seleção manual fora de ordem aprovados.
