\set ON_ERROR_STOP on
begin;

select id::text as biblioteca_user_id from auth.users where email = 'fixture-biblioteca@geef.local' \gset
select id::text as reader_user_id from auth.users where email = 'fixture-leitura@geef.local' \gset
select gen_random_uuid()::text as qa_book_id \gset
select gen_random_uuid()::text as qa_document_id \gset
select gen_random_uuid()::text as qa_tag \gset
select 'qa-audit/' || :'qa_tag' || '/missing.pdf' as missing_path \gset
select 'qa-audit/' || :'qa_tag' || '/unlinked.pdf' as unlinked_path \gset

insert into public.catalogo_livros (id,titulo,categoria,ativo)
values (:'qa_book_id', 'Livro QA auditoria Storage', 'QA', true);
insert into public.biblioteca_acervo_digital (
  id,livro_id,titulo,nome_arquivo,storage_path,content_type,tamanho_bytes,sha256_hex
) values (
  :'qa_document_id',:'qa_book_id','Documento sem objeto','missing.pdf',:'missing_path',
  'application/pdf',10,repeat('a',64)
);
insert into storage.objects (bucket_id,name,metadata)
values ('biblioteca-digital',:'unlinked_path','{"size":123,"mimetype":"application/pdf"}'::jsonb);

set local role authenticated;
select set_config('qa.missing_path', :'missing_path', true);
select set_config('qa.unlinked_path', :'unlinked_path', true);
select set_config('request.jwt.claims', '{"sub":"' || :'reader_user_id' || '","app_metadata":{"perfil":"leitor"}}', true);
do $$
begin
  begin
    perform public.biblioteca_auditar_storage_acervo_digital(25,0);
    raise exception 'O leitor consultou a auditoria privada do Storage.';
  exception when insufficient_privilege then null;
  end;
end;
$$;

select set_config('request.jwt.claims', '{"sub":"' || :'biblioteca_user_id' || '","app_metadata":{"pode_biblioteca":true}}', true);
do $$
declare v_result jsonb;
begin
  v_result := public.biblioteca_auditar_storage_acervo_digital(25,0);
  if (v_result->>'total')::integer < 2 then raise exception 'A auditoria não encontrou as duas divergências de QA: %', v_result; end if;
  if (v_result->'por_tipo'->>'referencia_sem_objeto')::integer < 1 then raise exception 'Faltou detectar referência sem objeto: %', v_result; end if;
  if (v_result->'por_tipo'->>'objeto_sem_referencia')::integer < 1 then raise exception 'Faltou detectar objeto sem referência: %', v_result; end if;
  if not exists (select 1 from jsonb_array_elements(v_result->'itens') item where item->>'storage_path' = current_setting('qa.missing_path')) then
    raise exception 'A referência sem objeto não apareceu na página da auditoria.';
  end if;
  if not exists (select 1 from jsonb_array_elements(v_result->'itens') item where item->>'storage_path' = current_setting('qa.unlinked_path')) then
    raise exception 'O objeto sem referência não apareceu na página da auditoria.';
  end if;
  begin
    perform public.biblioteca_auditar_storage_acervo_digital(101,0);
    raise exception 'A auditoria aceitou paginação acima do limite.';
  exception when check_violation then null;
  end;
end;
$$;

rollback;
\echo Auditoria somente leitura de referências e objetos no Storage e bloqueio por perfil aprovados.
