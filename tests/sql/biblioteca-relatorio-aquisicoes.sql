\set ON_ERROR_STOP on
begin;

select id::text as biblioteca_user_id from auth.users where email = 'fixture-biblioteca@geef.local' \gset
insert into public.biblioteca_fornecedores (nome)
values ('QA Relatório Aquisições')
on conflict (nome_normalizado) do nothing;
select id::text as supplier_id from public.biblioteca_fornecedores where nome_normalizado = 'qa relatório aquisições' \gset
select id::text as work_id from public.obras order by id limit 1 \gset
select gen_random_uuid()::text as order_id \gset

insert into public.biblioteca_pedidos_aquisicao (id, numero, fornecedor_id, status, criado_por, criado_em)
values (:'order_id'::uuid, 'QA-REL-ACQ-1', :'supplier_id'::uuid, 'solicitado', :'biblioteca_user_id'::uuid, now());
insert into public.biblioteca_itens_pedido_aquisicao (pedido_id, obra_id, quantidade_solicitada, quantidade_recebida)
values (:'order_id'::uuid, :'work_id'::uuid, 5, 3);
insert into public.biblioteca_relatorios_salvos (criado_por, nome, filtros)
values (:'biblioteca_user_id'::uuid, 'QA aquisições', '{"datasets":["aquisicoes"]}'::jsonb);

set local role authenticated;
select set_config('request.jwt.claim.sub', :'biblioteca_user_id', true);
do $$
begin
  if not exists (
    select 1 from public.library_report_acquisitions_summary(current_date, current_date)
    where status = 'solicitado' and pedidos = 1 and itens = 1
      and quantidade_solicitada = 5 and quantidade_recebida = 3
  ) then raise exception 'resumo operacional de aquisições não calculou quantidades'; end if;
  begin
    perform * from public.library_report_acquisitions_summary(current_date, current_date - 1);
    raise exception 'relatório de aquisições aceitou período invertido';
  exception when sqlstate '22023' then null;
  end;
end;
$$;

reset role;
set local role anon;
do $$
declare v_denied boolean := false;
begin
  begin
    perform * from public.library_report_acquisitions_summary();
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'usuário anônimo consultou relatório de aquisições'; end if;
end;
$$;
reset role;
rollback;
