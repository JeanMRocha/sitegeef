\set ON_ERROR_STOP on
begin;

select id::text as biblioteca_user_id from auth.users where email = 'fixture-biblioteca@geef.local' \gset
select id::text as reader_user_id from auth.users where email = 'fixture-leitura@geef.local' \gset
select id::text as unlinked_user_id from auth.users where email = 'fixture-admin@geef.local' \gset
select gen_random_uuid()::text as qa_person_id \gset
select gen_random_uuid()::text as qa_other_person_id \gset
select gen_random_uuid()::text as qa_allowlist_id \gset
select gen_random_uuid()::text as qa_other_allowlist_id \gset
select gen_random_uuid()::text as qa_book_id \gset
select gen_random_uuid()::text as qa_other_book_id \gset
select gen_random_uuid()::text as qa_work_id \gset
select gen_random_uuid()::text as qa_other_work_id \gset
select gen_random_uuid()::text as qa_copy_id \gset
select gen_random_uuid()::text as qa_other_copy_id \gset

insert into public.pessoas_allowlist (id, nome, email, ativo)
values (:'qa_allowlist_id', 'Leitor QA renovação', 'renovacao-leitor@qa.geef.local', true);
insert into public.pessoas (id, nome, email, status, allowlist_id)
values (:'qa_person_id', 'Leitor QA renovação', 'renovacao-leitor@qa.geef.local', 'ativo', :'qa_allowlist_id');
insert into public.pessoas_allowlist (id, nome, email, ativo)
values (:'qa_other_allowlist_id', 'Outra pessoa QA renovação', 'renovacao-outro@qa.geef.local', true);
insert into public.pessoas (id, nome, email, status, allowlist_id)
values (:'qa_other_person_id', 'Outra pessoa QA renovação', 'renovacao-outro@qa.geef.local', 'ativo', :'qa_other_allowlist_id');
update public.usuarios_sistema set pessoa_id = :'qa_person_id' where id = :'reader_user_id';
update public.biblioteca_configuracoes set prazo_padrao_dias = 14, max_renovacoes = 1, exige_associacao_ativa = false where id is true;
insert into public.biblioteca_datas_fechadas (data, motivo)
values (current_date + 14, 'Fechamento QA renovação')
on conflict (data) do update set motivo = excluded.motivo;

insert into public.catalogo_livros (id, titulo, categoria, ativo)
values (:'qa_book_id', 'Obra QA renovação própria', 'QA', true),
       (:'qa_other_book_id', 'Obra QA renovação alheia', 'QA', true);
insert into public.obras (id, livro_id, titulo, ativo)
values (:'qa_work_id', :'qa_book_id', 'Obra QA renovação própria', true),
       (:'qa_other_work_id', :'qa_other_book_id', 'Obra QA renovação alheia', true);
insert into public.exemplares (id, obra_id, codigo, situacao)
values (:'qa_copy_id', :'qa_work_id', 'QA-RENOV-001', 'disponivel'),
       (:'qa_other_copy_id', :'qa_other_work_id', 'QA-RENOV-002', 'disponivel');

set local role authenticated;
select set_config('request.jwt.claim.sub', :'biblioteca_user_id', true);
select set_config('request.jwt.claims', '{"sub":"' || :'biblioteca_user_id' || '","app_metadata":{"pode_biblioteca":true}}', true);
select set_config('qa.loan_id', (public.library_create_loan(:'qa_copy_id', :'qa_person_id', current_date + 2, current_date)).id::text, true);
select set_config('qa.other_loan_id', (public.library_create_loan(:'qa_other_copy_id', :'qa_other_person_id', current_date + 2, current_date)).id::text, true);
select set_config('qa.reader_id', :'reader_user_id', true);

select set_config('request.jwt.claim.sub', :'reader_user_id', true);
select set_config('request.jwt.claims', '{"sub":"' || :'reader_user_id' || '","app_metadata":{"perfil":"leitor"}}', true);
select set_config('qa.direct_loan_count', (
  select count(*)::text from public.emprestimos where id = current_setting('qa.loan_id')::uuid
), true);
select set_config('qa.renewed_due', renovacao.prazo_devolucao::text, true),
       set_config('qa.renewal_count', renovacao.renovacoes::text, true)
from public.library_reader_renew_loan(current_setting('qa.loan_id')::uuid) renovacao;

do $$
declare
  v_denied boolean := false;
begin
  if current_setting('qa.direct_loan_count') <> '0' then
    raise exception 'O leitor conseguiu consultar diretamente a tabela de empréstimos.';
  end if;
  if not has_function_privilege('authenticated', 'public.library_reader_renew_loan(uuid)', 'EXECUTE')
     or has_function_privilege('anon', 'public.library_reader_renew_loan(uuid)', 'EXECUTE') then
    raise exception 'A RPC de renovação não está limitada ao papel autenticado.';
  end if;
  if current_setting('qa.renewed_due')::date <> current_date + 15 then
    raise exception 'A renovação não aplicou o prazo padrão e o fechamento configurado.';
  end if;
  if current_setting('qa.renewal_count')::integer <> 1 then
    raise exception 'A renovação não incrementou o contador.';
  end if;

  begin
    perform public.library_reader_renew_loan(current_setting('qa.other_loan_id')::uuid);
  exception when check_violation then
    v_denied := true;
  end;
  if not v_denied then raise exception 'O leitor renovou empréstimo de outra pessoa.'; end if;

  v_denied := false;
  begin
    perform public.library_reader_renew_loan(current_setting('qa.loan_id')::uuid);
  exception when check_violation then
    v_denied := true;
  end;
  if not v_denied then raise exception 'A renovação excedeu o limite configurado.'; end if;
end;
$$;

select set_config('request.jwt.claim.sub', :'unlinked_user_id', true);
select set_config('request.jwt.claims', '{"sub":"' || :'unlinked_user_id' || '","app_metadata":{"perfil":"administrador"}}', true);
do $$
declare
  v_denied boolean := false;
begin
  begin
    perform public.library_reader_renew_loan(current_setting('qa.loan_id')::uuid);
  exception when insufficient_privilege then
    v_denied := true;
  end;
  if not v_denied then raise exception 'Conta sem pessoa vinculada usou a renovação de leitor.'; end if;
end;
$$;

reset role;
do $$
begin
  if not exists (
    select 1 from public.biblioteca_emprestimo_eventos evento
    where evento.emprestimo_id = current_setting('qa.loan_id')::uuid
      and evento.tipo = 'alterado'
      and evento.ator_id = current_setting('qa.reader_id')::uuid
      and evento.dados_novos ->> 'prazo_devolucao' = current_setting('qa.renewed_due')
  ) then
    raise exception 'A renovação não foi auditada com o ator e o prazo corretos.';
  end if;
  if (select prazo_devolucao from public.emprestimos where id = current_setting('qa.other_loan_id')::uuid) <> current_date + 2 then
    raise exception 'A tentativa sem titularidade alterou outro empréstimo.';
  end if;
end;
$$;
rollback;
\echo Renovação própria, RLS, papéis, conta vinculada, prazo, limite, auditoria e isolamento aprovados.
