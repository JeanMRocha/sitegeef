\set ON_ERROR_STOP on
begin;
select id::text as biblioteca_user_id from auth.users where email = 'fixture-biblioteca@geef.local' \gset
select id::text as leitura_user_id from auth.users where email = 'fixture-leitura@geef.local' \gset
select (current_date + 36500 + floor(random() * 36500)::integer)::text as qa_inventory_date \gset

insert into public.biblioteca_inventarios (titulo, estado, iniciado_por, total_snapshot, iniciado_em)
values ('QA resumo inventário ' || gen_random_uuid()::text, 'concluido', :'biblioteca_user_id'::uuid, 4, :'qa_inventory_date'::date)
returning id::text as qa_inventory_id \gset
insert into public.biblioteca_inventario_itens (inventario_id, codigo, resultado)
values
  (:'qa_inventory_id'::uuid, 'QA-REPORT-LOC', 'localizado'),
  (:'qa_inventory_id'::uuid, 'QA-REPORT-MISS', 'nao_localizado'),
  (:'qa_inventory_id'::uuid, 'QA-REPORT-PENDING', 'pendente'),
  (:'qa_inventory_id'::uuid, 'QA-REPORT-EXTRA', 'extra'),
  (:'qa_inventory_id'::uuid, 'QA-REPORT-EXTRA-2', 'extra');
select set_config('qa.inventory_date', :'qa_inventory_date', true);

set local role authenticated;
select set_config('request.jwt.claim.sub', :'biblioteca_user_id', true);
do $$
begin
  if not exists (
    select 1 from public.library_report_inventory_summary(current_setting('qa.inventory_date')::date, current_setting('qa.inventory_date')::date, null, null)
    where estado = 'concluido' and sessoes = 1 and exemplares_esperados = 4
      and localizados = 1 and nao_localizados = 1 and pendentes = 1 and extras = 2
  ) then
    raise exception 'resumo de inventário não contou sessões e resultados corretamente';
  end if;
  begin
    perform * from public.library_report_inventory_summary(current_setting('qa.inventory_date')::date, current_setting('qa.inventory_date')::date - 1, null, null);
    raise exception 'relatório de inventário aceitou período invertido';
  exception when sqlstate '22023' then
    null;
  end;
end;
$$;

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'leitura_user_id', true);
do $$
declare v_denied boolean := false;
begin
  begin
    perform * from public.library_report_inventory_summary();
  exception when insufficient_privilege then
    v_denied := true;
  end;
  if not v_denied then raise exception 'perfil Leitura consultou o resumo administrativo de inventário'; end if;
end;
$$;
reset role;
rollback;
