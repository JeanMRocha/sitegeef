\set ON_ERROR_STOP on
begin;
select id::text as biblioteca_user_id from auth.users where email = 'fixture-biblioteca@geef.local' \gset
select id::text as reader_user_id from auth.users where email = 'fixture-leitura@geef.local' \gset
select gen_random_uuid()::text as qa_person_id \gset
select gen_random_uuid()::text as qa_allowlist_id \gset
select gen_random_uuid()::text as qa_book_id \gset
select gen_random_uuid()::text as qa_work_id \gset
select gen_random_uuid()::text as qa_copy_id \gset
select gen_random_uuid()::text as qa_loan_id \gset

insert into public.pessoas_allowlist (id,nome,email,ativo)
values (:'qa_allowlist_id','Pessoa QA reconciliação','reconciliacao@qa.geef.local',true);
insert into public.pessoas (id,nome,email,status,allowlist_id)
values (:'qa_person_id','Pessoa QA reconciliação','reconciliacao@qa.geef.local','ativo',:'qa_allowlist_id');
insert into public.catalogo_livros (id,titulo,categoria,ativo)
values (:'qa_book_id','Obra QA reconciliação','QA',true);
insert into public.obras (id,livro_id,titulo,ativo)
values (:'qa_work_id',:'qa_book_id','Obra QA reconciliação',true);
insert into public.exemplares (id,obra_id,codigo,situacao)
values (:'qa_copy_id',:'qa_work_id','QA-RECONCILIACAO-001','emprestado');
set local session_replication_role = replica;
insert into public.emprestimos (id,exemplar_id,pessoa_id,data_retirada,prazo_devolucao,status)
values (:'qa_loan_id',:'qa_copy_id',:'qa_person_id',current_date - 12,current_date - 5,'devolvido');
set local session_replication_role = origin;
update public.emprestimos set data_devolucao = current_date - 3 where id = :'qa_loan_id';

set local role authenticated;
select set_config('qa.loan_id', :'qa_loan_id', true);
select set_config('request.jwt.claims', '{"sub":"' || :'reader_user_id' || '","app_metadata":{"perfil":"leitor"}}', true);
do $$
begin
  begin
    perform public.biblioteca_abrir_reconciliacao_emprestimo(current_setting('qa.loan_id')::uuid,'dados_historicos','Resumo QA da divergência','Detalhes de validação do caso QA.');
    raise exception 'O perfil de leitura abriu uma reconciliação.';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.biblioteca_emprestimo_reconciliacoes (emprestimo_id,categoria,resumo,detalhes,criado_por)
    values (current_setting('qa.loan_id')::uuid,'outro','Inserção direta indevida','Tentativa sem RPC protegido.','00000000-0000-0000-0000-000000000000');
    raise exception 'O perfil de leitura escreveu diretamente na tabela.';
  exception when insufficient_privilege then null;
  end;
end;
$$;

select set_config('request.jwt.claims', '{"sub":"' || :'biblioteca_user_id' || '","app_metadata":{"pode_biblioteca":true}}', true);
do $$
declare v_case uuid; v_open jsonb; v_before jsonb; v_after jsonb;
begin
  select jsonb_build_object('data_retirada',data_retirada,'prazo_devolucao',prazo_devolucao,'data_devolucao',data_devolucao,'status',status)
  into v_before from public.emprestimos where id = current_setting('qa.loan_id')::uuid;
  v_case := public.biblioteca_abrir_reconciliacao_emprestimo(
    current_setting('qa.loan_id')::uuid,'data_retirada','Conferir data antiga do empréstimo','Comparar o registro importado com o comprovante físico arquivado.'
  );
  select to_jsonb(c) into v_open from public.biblioteca_emprestimo_reconciliacoes c where id = v_case;
  if v_open->>'estado' <> 'aberta' then raise exception 'A divergência não foi criada como aberta: %', v_open; end if;
  if not exists (select 1 from public.biblioteca_emprestimo_reconciliacao_eventos where reconciliacao_id = v_case and tipo = 'aberta') then
    raise exception 'A abertura não criou evento append-only.';
  end if;
  if public.biblioteca_resolver_reconciliacao_emprestimo(v_case,'Comprovante conferido; datas históricas estavam corretas.') is distinct from true then
    raise exception 'A reconciliação não foi encerrada.';
  end if;
  begin
    perform public.biblioteca_resolver_reconciliacao_emprestimo(v_case,'Tentativa de duplicar o encerramento.');
    raise exception 'A reconciliação resolvida foi encerrada novamente.';
  exception when check_violation then null;
  end;
  select jsonb_build_object('data_retirada',data_retirada,'prazo_devolucao',prazo_devolucao,'data_devolucao',data_devolucao,'status',status)
  into v_after from public.emprestimos where id = current_setting('qa.loan_id')::uuid;
  if v_before <> v_after then raise exception 'A reconciliação alterou o empréstimo: antes %, depois %',v_before,v_after; end if;
  if (select count(*) from public.biblioteca_emprestimo_reconciliacao_eventos where reconciliacao_id = v_case) <> 2 then
    raise exception 'A abertura e resolução não preservaram exatamente dois eventos.';
  end if;
end;
$$;

rollback;
\echo Reconciliação validada: RBAC, trilha append-only, resolução única e empréstimo sem alteração aprovados.
