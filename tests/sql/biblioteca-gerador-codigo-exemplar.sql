\set ON_ERROR_STOP on
begin;

select id::text as biblioteca_user_id from auth.users where email = 'fixture-biblioteca@geef.local' \gset
select id::text as reader_user_id from auth.users where email = 'fixture-leitura@geef.local' \gset
select gen_random_uuid()::text as qa_book_id \gset
select gen_random_uuid()::text as qa_work_id \gset
select gen_random_uuid()::text as qa_pattern_id \gset
select gen_random_uuid()::text as qa_disabled_pattern_id \gset
select 'QA-PADRAO-' || replace(gen_random_uuid()::text, '-', '') as qa_pattern_name \gset
select 'QA-INATIVO-' || replace(gen_random_uuid()::text, '-', '') as qa_disabled_pattern_name \gset

insert into public.catalogo_livros (id, titulo, categoria, ativo)
values (:'qa_book_id', 'Obra QA gerador de códigos', 'QA', true);
insert into public.obras (id, livro_id, titulo, categoria, ativo)
values (:'qa_work_id', :'qa_book_id', 'Obra QA gerador de códigos', 'QA', true);
insert into public.exemplares (obra_id, codigo, situacao)
values (:'qa_work_id', 'QA-GER-001-X', 'disponivel');

set local role authenticated;
select set_config('request.jwt.claim.sub', :'biblioteca_user_id', true);
select set_config('request.jwt.claims', '{"sub":"' || :'biblioteca_user_id' || '","app_metadata":{"pode_biblioteca":true}}', true);
select public.biblioteca_padroes_codigo_exemplar_criar(:'qa_pattern_name', 'QA-GER-', '-X', 3)::text as qa_pattern_id \gset
select set_config('qa.pattern_id', :'qa_pattern_id', true);
select set_config('qa.work_id', :'qa_work_id', true);
select set_config('qa.generated_codes', (
  select string_agg(codigo, ',' order by codigo)
  from public.biblioteca_gerar_exemplares_por_padrao(:'qa_work_id', :'qa_pattern_id', 3)
), true);

do $$
begin
  if current_setting('qa.generated_codes') <> 'QA-GER-002-X,QA-GER-003-X,QA-GER-004-X' then
    raise exception 'A geração não pulou o código manual existente nem manteve a sequência.';
  end if;
  if (select proximo_numero from public.biblioteca_padroes_codigo_exemplar where id = current_setting('qa.pattern_id')::uuid) <> 5 then
    raise exception 'O contador do padrão não avançou junto com o lote.';
  end if;
  if (select count(*) from public.exemplares where obra_id = (select id from public.obras where titulo = 'Obra QA gerador de códigos' limit 1) and codigo like 'QA-GER-%') <> 4 then
    raise exception 'O lote não criou todas as cópias e preservou o exemplar manual.';
  end if;
end;
$$;

do $$
begin
  begin
    perform public.biblioteca_gerar_exemplares_por_padrao(current_setting('qa.work_id')::uuid, current_setting('qa.pattern_id')::uuid, 501);
    raise exception 'O gerador aceitou quantidade acima do limite.';
  exception when sqlstate '22023' then null;
  end;
end;
$$;

select public.biblioteca_padroes_codigo_exemplar_criar(:'qa_disabled_pattern_name', 'QA-OFF-', '', 2)::text as qa_disabled_pattern_id \gset
select set_config('qa.disabled_pattern_id', :'qa_disabled_pattern_id', true);
select public.biblioteca_padroes_codigo_exemplar_definir_ativo(:'qa_disabled_pattern_id', false);
do $$
begin
  begin
    perform public.biblioteca_gerar_exemplares_por_padrao(current_setting('qa.work_id')::uuid, current_setting('qa.disabled_pattern_id')::uuid, 1);
    raise exception 'O gerador aceitou padrão inativo.';
  exception when sqlstate '22023' then null;
  end;
end;
$$;

select set_config('request.jwt.claim.sub', :'reader_user_id', true);
select set_config('request.jwt.claims', '{"sub":"' || :'reader_user_id' || '","app_metadata":{"perfil":"leitor"}}', true);
do $$
begin
  begin
    perform public.biblioteca_gerar_exemplares_por_padrao(current_setting('qa.work_id')::uuid, current_setting('qa.pattern_id')::uuid, 1);
    raise exception 'A conta de leitura conseguiu gerar exemplares.';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.biblioteca_padroes_codigo_exemplar_criar('Padrão proibido QA', 'NO-', '', 2);
    raise exception 'A conta de leitura conseguiu criar um padrão.';
  exception when insufficient_privilege then null;
  end;
end;
$$;

reset role;
do $$
begin
  if has_function_privilege('anon', 'public.biblioteca_gerar_exemplares_por_padrao(uuid,uuid,integer,uuid,text,text)', 'EXECUTE') then
    raise exception 'A função de geração pode ser chamada anonimamente.';
  end if;
  if has_table_privilege('authenticated', 'public.biblioteca_padroes_codigo_exemplar', 'INSERT,UPDATE,DELETE') then
    raise exception 'A API autenticada pode gravar padrões sem a RPC autorizada.';
  end if;
end;
$$;

rollback;
\echo 'Gerador de exemplares: sequenciamento, colisão manual, limite, inativação e RBAC aprovados.'
