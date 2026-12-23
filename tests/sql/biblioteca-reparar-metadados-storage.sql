\set ON_ERROR_STOP on
begin;

select id::text as biblioteca_user_id from auth.users where email = 'fixture-biblioteca@geef.local' \gset
select id::text as reader_user_id from auth.users where email = 'fixture-leitura@geef.local' \gset
select gen_random_uuid()::text as qa_book_id \gset
select gen_random_uuid()::text as qa_document_id \gset
select gen_random_uuid()::text as qa_tag \gset
select 'qa-repair/' || :'qa_tag' || '/arquivo.pdf' as qa_path \gset

insert into public.catalogo_livros (id,titulo,categoria,ativo)
values (:'qa_book_id', 'Livro QA reparo Storage', 'QA', true);
insert into public.biblioteca_acervo_digital (
  id,livro_id,titulo,nome_arquivo,storage_path,content_type,tamanho_bytes,sha256_hex
) values (
  :'qa_document_id',:'qa_book_id','Documento QA','arquivo.pdf',:'qa_path','text/plain',10,repeat('c',64)
);
insert into storage.objects (bucket_id,name,metadata)
values ('biblioteca-digital',:'qa_path','{"size":123,"mimetype":"application/pdf"}'::jsonb);

set local role authenticated;
select set_config('qa.document_id', :'qa_document_id', true);
select set_config('request.jwt.claims', '{"sub":"' || :'reader_user_id' || '","app_metadata":{"perfil":"leitor"}}', true);
do $$
begin
  begin
    perform public.biblioteca_reparar_metadados_storage(current_setting('qa.document_id')::uuid);
    raise exception 'O leitor alterou metadados do acervo digital.';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.biblioteca_listar_reparos_metadados_storage(25,0);
    raise exception 'O leitor consultou o histórico operacional do acervo digital.';
  exception when insufficient_privilege then null;
  end;
end;
$$;

select set_config('request.jwt.claims', '{"sub":"' || :'biblioteca_user_id' || '","app_metadata":{"pode_biblioteca":true}}', true);
do $$
declare v_result jsonb;
begin
  v_result := public.biblioteca_reparar_metadados_storage(current_setting('qa.document_id')::uuid);
  if v_result->>'atualizado' <> 'true' then raise exception 'Metadados divergentes não foram reparados: %', v_result; end if;
  if not exists (
    select 1 from public.biblioteca_acervo_digital
    where id = current_setting('qa.document_id')::uuid and tamanho_bytes = 123 and content_type = 'application/pdf'
  ) then raise exception 'O cadastro não recebeu os metadados validados do objeto.'; end if;
  v_result := public.biblioteca_reparar_metadados_storage(current_setting('qa.document_id')::uuid);
  if v_result->>'atualizado' <> 'false' then raise exception 'O reparo idempotente gravou auditoria duplicada: %', v_result; end if;
  v_result := public.biblioteca_listar_reparos_metadados_storage(25,0);
  if (v_result->>'total')::integer < 1 or not exists (
    select 1 from jsonb_array_elements(v_result->'itens') item
    where item->>'documento_id' = current_setting('qa.document_id')
      and item->>'tipo_evento' = 'metadados_corrigidos'
      and item->>'resultado' = 'concluido'
      and item->'valores_anteriores'->>'content_type' = 'text/plain'
      and item->'valores_novos'->>'content_type' = 'application/pdf'
  ) then raise exception 'O perfil de consulta não recebeu o histórico do reparo: %', v_result; end if;
  update storage.objects set metadata = '{"size":0,"mimetype":"application/pdf"}'::jsonb
  where bucket_id = 'biblioteca-digital' and name like 'qa-repair/%/arquivo.pdf';
  begin
    perform public.biblioteca_reparar_metadados_storage(current_setting('qa.document_id')::uuid);
    raise exception 'O reparo aceitou tamanho zero.';
  exception when check_violation then null;
  end;
  update storage.objects set metadata = '{"size":123,"mimetype":"application/x-executable"}'::jsonb
  where bucket_id = 'biblioteca-digital' and name like 'qa-repair/%/arquivo.pdf';
  begin
    perform public.biblioteca_reparar_metadados_storage(current_setting('qa.document_id')::uuid);
    raise exception 'O reparo aceitou MIME não permitido.';
  exception when check_violation then null;
  end;
end;
$$;

reset role;
do $$
begin
  if (select count(*) from public.biblioteca_acervo_digital_auditoria_integridade where documento_id = current_setting('qa.document_id')::uuid) <> 1 then
    raise exception 'O reparo não criou exatamente uma trilha de auditoria.';
  end if;
end;
$$;

rollback;
\echo Reparo manual validado: controle RBAC, MIME/tamanho permitidos e trilha idempotente aprovados.
