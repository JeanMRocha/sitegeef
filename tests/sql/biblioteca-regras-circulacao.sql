\set ON_ERROR_STOP on
begin;

select id::text as biblioteca_user_id from auth.users where email = 'fixture-biblioteca@geef.local' \gset
select gen_random_uuid()::text as qa_person_id \gset
select gen_random_uuid()::text as qa_person2_id \gset
select gen_random_uuid()::text as qa_allowlist_id \gset
select gen_random_uuid()::text as qa_allowlist2_id \gset
select gen_random_uuid()::text as qa_type_id \gset
select gen_random_uuid()::text as qa_material_id \gset
select gen_random_uuid()::text as qa_collection_id \gset
select gen_random_uuid()::text as qa_book_id \gset
select gen_random_uuid()::text as qa_work_id \gset
select gen_random_uuid()::text as qa_copy_id \gset
select gen_random_uuid()::text as qa_copy2_id \gset

insert into public.pessoas_allowlist (id, nome, email, ativo)
values (:'qa_allowlist_id', 'Pessoa QA regras', 'regras-circulacao@qa.geef.local', true);
insert into public.pessoas (id, nome, email, status, allowlist_id)
values (:'qa_person_id', 'Pessoa QA regras', 'regras-circulacao@qa.geef.local', 'ativo', :'qa_allowlist_id');
insert into public.pessoas_allowlist (id, nome, email, ativo)
values (:'qa_allowlist2_id', 'Pessoa QA regras material', 'regras-material@qa.geef.local', true);
insert into public.pessoas (id, nome, email, status, allowlist_id)
values (:'qa_person2_id', 'Pessoa QA regras material', 'regras-material@qa.geef.local', 'ativo', :'qa_allowlist2_id');
insert into public.biblioteca_tipos_associacao (id, nome) values (:'qa_type_id', 'Tipo QA circulação');
insert into public.biblioteca_associacoes (pessoa_id, tipo_associacao_id, status, inicio_em)
values (:'qa_person_id', :'qa_type_id', 'ativo', current_date);
select id::text as qa_association_id from public.biblioteca_associacoes where pessoa_id = :'qa_person_id'::uuid \gset
insert into public.catalogo_tipos_materiais (id, nome) values (:'qa_material_id', 'Material QA circulação');
insert into public.catalogo_colecoes (id, nome) values (:'qa_collection_id', 'Coleção QA circulação');
insert into public.catalogo_livros (id, titulo, categoria, tipo_material, colecao, tipo_material_id, colecao_id, ativo)
values (:'qa_book_id', 'Obra QA regras', 'QA', 'Material QA circulação', 'Coleção QA circulação', :'qa_material_id', :'qa_collection_id', true);
insert into public.obras (id, livro_id, titulo, ativo)
values (:'qa_work_id', :'qa_book_id', 'Obra QA regras', true);
insert into public.exemplares (id, obra_id, codigo, situacao)
values (:'qa_copy_id', :'qa_work_id', 'QA-REGRAS-001', 'disponivel');
insert into public.exemplares (id, obra_id, codigo, situacao)
values (:'qa_copy2_id', :'qa_work_id', 'QA-REGRAS-002', 'disponivel');

set local role authenticated;
select set_config('request.jwt.claim.sub', :'biblioteca_user_id', true);
select set_config('request.jwt.claims', '{"sub":"' || :'biblioteca_user_id' || '","app_metadata":{"pode_biblioteca":true}}', true);
select set_config('qa.copy_id', :'qa_copy_id', true);
select set_config('qa.copy2_id', :'qa_copy2_id', true);
select set_config('qa.work_id', :'qa_work_id', true);
select set_config('qa.person_id', :'qa_person_id', true);
select set_config('qa.person2_id', :'qa_person2_id', true);
select set_config('qa.association_id', :'qa_association_id', true);
select public.biblioteca_salvar_regra_circulacao(null, :'qa_type_id', null, null, 21, 1, 4) as qa_association_rule \gset
select public.biblioteca_salvar_regra_circulacao(null, null, :'qa_material_id', null, 10, 2, 3) as qa_material_rule \gset
select public.biblioteca_salvar_regra_circulacao(null, :'qa_type_id', :'qa_material_id', :'qa_collection_id', 5, 0, 1) as qa_exact_rule \gset
select set_config('qa.rule_id', :'qa_exact_rule', true);
select set_config('qa.policy', (select prazo_dias || ':' || max_renovacoes || ':' || limite_emprestimos_pessoa from public.biblioteca_resolver_regras_circulacao(:'qa_person_id', :'qa_copy_id', current_date)), true);
select set_config('qa.material_policy', (select prazo_dias || ':' || max_renovacoes || ':' || limite_emprestimos_pessoa from public.biblioteca_resolver_regras_circulacao(:'qa_person2_id', :'qa_copy_id', current_date)), true);
do $$
begin
  begin
    perform public.library_create_loan(current_setting('qa.copy_id')::uuid, current_setting('qa.person_id')::uuid, current_date + 6, current_date);
    raise exception 'A regra permitiu prazo acima do limite.';
  exception when check_violation then null;
  end;
end;
$$;
select set_config('qa.loan_due', (public.library_create_loan(:'qa_copy_id', :'qa_person_id', current_date + 5, current_date)).prazo_devolucao::text, true);
select set_config('qa.loan_id', (select id::text from public.emprestimos where exemplar_id = :'qa_copy_id'), true);
select set_config('qa.reservation_id', (public.library_create_reservation(:'qa_person_id', :'qa_work_id')).id::text, true);
select set_config('qa.audit_count', (select count(*)::text from public.biblioteca_regras_circulacao_eventos), true);
select public.biblioteca_salvar_regra_circulacao(:'qa_exact_rule', :'qa_type_id', :'qa_material_id', :'qa_collection_id', 6, 0, 1);
select public.biblioteca_remover_regra_circulacao(:'qa_association_rule');
select set_config('qa.audit_after_crud', (select count(*)::text from public.biblioteca_regras_circulacao_eventos), true);

do $$
begin
  if current_setting('qa.policy') <> '5:0:1' then raise exception 'A regra exata não prevaleceu sobre os escopos mais gerais.'; end if;
  if current_setting('qa.material_policy') <> '10:2:3' then raise exception 'A regra por tipo de material não foi aplicada sem tipo de associação correspondente.'; end if;
  if current_setting('qa.loan_due')::date <> current_date + 5 then raise exception 'O RPC não aplicou o prazo específico.'; end if;
  if current_setting('qa.audit_count')::integer <> 3 or current_setting('qa.audit_after_crud')::integer <> 5 then raise exception 'A auditoria não registrou criação, edição e remoção.'; end if;
  begin
    perform public.library_create_loan(current_setting('qa.copy2_id')::uuid, current_setting('qa.person_id')::uuid, current_date + 5, current_date);
    raise exception 'A regra de limite simultâneo permitiu um segundo empréstimo.';
  exception when check_violation then null;
  end;
  begin
    perform public.library_renew_loan(current_setting('qa.loan_id')::uuid, current_date + 8, 'QA');
    raise exception 'A regra com zero renovações permitiu renovar.';
  exception when check_violation then null;
  end;
end;
$$;

select public.biblioteca_salvar_regra_circulacao(:'qa_exact_rule', :'qa_type_id', :'qa_material_id', :'qa_collection_id', 21, 1, 4);
select public.biblioteca_definir_bloqueio_circulacao(
  :'qa_association_id'::uuid, true
);
select set_config('qa.bloqueio_listado', (
  select circulacao_bloqueada::text
  from public.biblioteca_listar_bloqueios_circulacao(null)
  where id = :'qa_association_id'::uuid
), true);
do $$
declare
  v_denied boolean;
begin
  if current_setting('qa.bloqueio_listado') <> 'true' then
    raise exception 'a leitura protegida não retornou o estado do bloqueio';
  end if;
  v_denied := false;
  begin
    perform public.library_create_loan(current_setting('qa.copy2_id')::uuid, current_setting('qa.person_id')::uuid, current_date + 5, current_date);
  exception when check_violation then v_denied := true;
  end;
  if not v_denied then raise exception 'associação bloqueada permitiu novo empréstimo'; end if;

  v_denied := false;
  begin
    perform public.library_renew_loan(current_setting('qa.loan_id')::uuid, current_date + 8, 'QA bloqueio');
  exception when check_violation then v_denied := true;
  end;
  if not v_denied then raise exception 'associação bloqueada permitiu renovar empréstimo'; end if;

  v_denied := false;
  begin
    perform public.library_confirm_reservation(current_setting('qa.reservation_id')::uuid, current_setting('qa.copy2_id')::uuid);
  exception when check_violation then v_denied := true;
  end;
  if not v_denied then raise exception 'associação bloqueada permitiu confirmar reserva'; end if;

  perform public.library_cancel_reservation(current_setting('qa.reservation_id')::uuid);
  v_denied := false;
  begin
    perform public.library_create_reservation(current_setting('qa.person_id')::uuid, current_setting('qa.work_id')::uuid);
  exception when check_violation then v_denied := true;
  end;
  if not v_denied then raise exception 'associação bloqueada permitiu nova reserva'; end if;
end;
$$;
select public.biblioteca_definir_bloqueio_circulacao(
  :'qa_association_id'::uuid, false
);
reset role;
update public.biblioteca_configuracoes
set multa_atraso_dia = 2, multa_atraso_maxima = 0, multa_carencia_dias = 2
where id is true;
insert into public.emprestimos (exemplar_id, pessoa_id, data_retirada, prazo_devolucao)
values (:'qa_copy2_id', :'qa_person_id', current_date - 10, current_date - 5);
update public.emprestimos set status = 'devolvido', data_devolucao = current_date - 2
where exemplar_id = :'qa_copy2_id';
do $$
begin
  if not exists (
    select 1 from public.biblioteca_multas m join public.emprestimos e on e.id = m.emprestimo_id
    where e.exemplar_id = current_setting('qa.copy2_id')::uuid
      and m.dias_atraso = 1 and m.valor_total = 2
  ) then raise exception 'A carência de dois dias não descontou os dias gratuitos da multa.'; end if;
  end if;
end;
$$;
update public.emprestimos set status = 'devolvido', data_devolucao = prazo_devolucao + 2
where id = current_setting('qa.loan_id')::uuid;
do $$
begin
  if exists (
    select 1 from public.biblioteca_multas where emprestimo_id = current_setting('qa.loan_id')::uuid
  ) then raise exception 'A tolerância igual a dois dias gerou multa.'; end if;
end;
$$;
do $$
begin
  if not exists (
    select 1 from public.biblioteca_associacao_eventos
    where associacao_id = current_setting('qa.association_id')::uuid
      and acao = 'circulacao_alterada'
      and campos_alterados = array['circulacao_bloqueada']
      and circulacao_bloqueada_anterior is true
      and circulacao_bloqueada_nova is false
  ) then raise exception 'auditoria não registrou bloqueio e liberação de circulação'; end if;
  if (select circulacao_bloqueada from public.biblioteca_associacoes where id = current_setting('qa.association_id')::uuid) then
    raise exception 'liberação de circulação não foi persistida';
  end if;
end;
$$;

set local role authenticated;
select set_config('request.jwt.claim.sub', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', true);
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","app_metadata":{"pode_livraria":true}}', true);
do $$
begin
  begin
    perform * from public.biblioteca_resolver_regras_circulacao('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', current_date);
    raise exception 'A Livraria resolveu regra privada da Biblioteca.';
  exception when insufficient_privilege then null;
  end;
  begin
    perform * from public.biblioteca_listar_regras_circulacao();
    raise exception 'A Livraria listou regras privadas.';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.biblioteca_salvar_regra_circulacao(null, null, null, null, 5, 0, 1);
    raise exception 'A Livraria criou regra privada.';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.biblioteca_remover_regra_circulacao(current_setting('qa.rule_id')::uuid);
    raise exception 'A Livraria removeu regra privada.';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.biblioteca_definir_bloqueio_circulacao(current_setting('qa.association_id')::uuid, true);
    raise exception 'A Livraria alterou o bloqueio de circulação.';
  exception when insufficient_privilege then null;
  end;
  begin
    perform * from public.biblioteca_listar_bloqueios_circulacao(null);
    raise exception 'A Livraria consultou os bloqueios de circulação.';
  exception when insufficient_privilege then null;
  end;
  if exists (select 1 from public.biblioteca_regras_circulacao) then raise exception 'A Livraria leu regras privadas diretamente.'; end if;
  if exists (select 1 from public.biblioteca_regras_circulacao_eventos) then raise exception 'A Livraria leu a auditoria privada.'; end if;
end;
$$;

rollback;
\echo Regras de circulação por associação, material e coleção, precedência, renovação e RLS aprovados.
