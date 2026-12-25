\set ON_ERROR_STOP on
begin;
select id::text as biblioteca_user_id from auth.users where email = 'fixture-biblioteca@geef.local' \gset
select id::text as reader_user_id from auth.users where email = 'fixture-leitura@geef.local' \gset
select gen_random_uuid()::text as qa_tag \gset
select gen_random_uuid()::text as qa_book_id \gset
select gen_random_uuid()::text as qa_document_id \gset
select 'qa-delete/' || :'qa_tag' || '/arquivo.pdf' as qa_path \gset

insert into public.catalogo_livros (id,titulo,categoria,ativo)
values (:'qa_book_id','Livro QA exclusão auditada','QA',true);
insert into public.biblioteca_acervo_digital (
  id,livro_id,titulo,nome_arquivo,storage_path,content_type,tamanho_bytes,sha256_hex
) values (
  :'qa_document_id',:'qa_book_id','Documento QA','arquivo.pdf',:'qa_path','application/pdf',128,repeat('d',64)
);

set local role authenticated;
select set_config('qa.document_id', :'qa_document_id', true);
select set_config('request.jwt.claims', '{"sub":"' || :'reader_user_id' || '","app_metadata":{"perfil":"leitor"}}', true);
do $$
begin
  begin
    perform public.biblioteca_iniciar_remocao_documento_digital(current_setting('qa.document_id')::uuid);
    raise exception 'O perfil de leitura iniciou a remoção de anexo.';
  exception when insufficient_privilege then null;
  end;
end;
$$;

select set_config('request.jwt.claims', '{"sub":"' || :'biblioteca_user_id' || '","app_metadata":{"pode_biblioteca":true}}', true);
do $$
declare v_audit uuid; v_history jsonb;
begin
  v_audit := public.biblioteca_iniciar_remocao_documento_digital(current_setting('qa.document_id')::uuid);
  perform set_config('qa.audit_id', v_audit::text, true);
  v_history := public.biblioteca_listar_reparos_metadados_storage(100,0);
  if not exists (
    select 1 from jsonb_array_elements(v_history->'itens') item
    where item->>'id' = v_audit::text and item->>'tipo_evento' = 'documento_removido' and item->>'resultado' = 'em_andamento'
      and item->'valores_anteriores'->>'sha256_hex' = repeat('d',64)
  ) then raise exception 'A remoção não foi auditada antes da alteração: %',v_history; end if;
  if public.biblioteca_finalizar_remocao_documento_digital(v_audit,'falhou',false,false) is distinct from true then
    raise exception 'A falha não foi registrada.';
  end if;
  begin
    perform public.biblioteca_finalizar_remocao_documento_digital(v_audit,'concluido',true,true);
    raise exception 'O mesmo evento de remoção foi finalizado duas vezes.';
  exception when no_data_found then null;
  end;
end;
$$;

rollback;
\echo Exclusão de anexo validada: bloqueio RBAC, hash auditado antes da operação e fechamento único aprovados.
