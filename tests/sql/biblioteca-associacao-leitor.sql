\set ON_ERROR_STOP on
begin;

select id::text as reader_user_id from auth.users where email = 'fixture-leitura@geef.local' \gset
select id::text as unlinked_user_id from auth.users where email = 'fixture-admin@geef.local' \gset
select gen_random_uuid()::text as qa_person_id \gset
select gen_random_uuid()::text as qa_other_person_id \gset
select gen_random_uuid()::text as qa_allowlist_id \gset
select gen_random_uuid()::text as qa_other_allowlist_id \gset
select gen_random_uuid()::text as qa_type_id \gset

insert into public.pessoas_allowlist (id, nome, email, ativo)
values (:'qa_allowlist_id', 'Leitor QA associação', 'associacao-leitor@qa.geef.local', true);
insert into public.pessoas (id, nome, email, status, allowlist_id)
values (:'qa_person_id', 'Leitor QA associação', 'associacao-leitor@qa.geef.local', 'ativo', :'qa_allowlist_id');
insert into public.pessoas_allowlist (id, nome, email, ativo)
values (:'qa_other_allowlist_id', 'Outra pessoa QA associação', 'associacao-outro@qa.geef.local', true);
insert into public.pessoas (id, nome, email, status, allowlist_id)
values (:'qa_other_person_id', 'Outra pessoa QA associação', 'associacao-outro@qa.geef.local', 'ativo', :'qa_other_allowlist_id');
update public.usuarios_sistema set pessoa_id = :'qa_person_id' where id = :'reader_user_id';
insert into public.biblioteca_tipos_associacao (id, nome) values (:'qa_type_id', 'Tipo QA leitor');
insert into public.biblioteca_associacoes (pessoa_id, tipo_associacao_id, status, inicio_em, fim_em)
values (:'qa_person_id', :'qa_type_id', 'ativo', current_date - 10, current_date + 30),
       (:'qa_other_person_id', :'qa_type_id', 'ativo', current_date - 10, current_date + 30);

set local role authenticated;
select set_config('request.jwt.claim.sub', :'reader_user_id', true);
select set_config('request.jwt.claims', '{"sub":"' || :'reader_user_id' || '","app_metadata":{"perfil":"leitor"}}', true);
select set_config('qa.direct_association_blocked',
  (not has_table_privilege('authenticated', 'public.biblioteca_associacoes', 'SELECT'))::text,
  true);
select set_config('qa.own_association_count', count(*)::text, true),
       set_config('qa.own_card_code', min(associacao.codigo_cartao), true),
       set_config('qa.own_name', min(associacao.nome), true),
       set_config('qa.own_type', min(associacao.tipo_associacao_nome), true)
from public.library_reader_list_own_associations() associacao;

do $$
begin
  if current_setting('qa.direct_association_blocked') <> 'true' then
    raise exception 'O leitor consultou diretamente a tabela de associações.';
  end if;
  if current_setting('qa.own_association_count') <> '1' then
    raise exception 'A RPC não limitou a resposta à associação da pessoa da sessão.';
  end if;
  if current_setting('qa.own_name') <> 'Leitor QA associação'
     or current_setting('qa.own_type') <> 'Tipo QA leitor'
     or current_setting('qa.own_card_code') !~ '^GEEF-BIB-[0-9]{8,}$' then
    raise exception 'A carteirinha própria não retornou os campos necessários.';
  end if;
  if not has_function_privilege('authenticated', 'public.library_reader_list_own_associations()', 'EXECUTE')
     or has_function_privilege('anon', 'public.library_reader_list_own_associations()', 'EXECUTE') then
    raise exception 'A RPC de associação não está limitada a sessões autenticadas.';
  end if;
end;
$$;

select set_config('request.jwt.claim.sub', :'unlinked_user_id', true);
select set_config('request.jwt.claims', '{"sub":"' || :'unlinked_user_id' || '","app_metadata":{"perfil":"administrador"}}', true);
do $$
begin
  if exists (select 1 from public.library_reader_list_own_associations()) then
    raise exception 'Conta sem pessoa vinculada recebeu associação de leitor.';
  end if;
end;
$$;

rollback;
\echo Carteirinha e associação próprias, isolamento de outras pessoas e negação de leitura direta aprovados.
