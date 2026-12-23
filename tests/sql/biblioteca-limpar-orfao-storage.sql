\set ON_ERROR_STOP on
begin;

select id::text as biblioteca_user_id from auth.users where email = 'fixture-biblioteca@geef.local' \gset
select id::text as reader_user_id from auth.users where email = 'fixture-leitura@geef.local' \gset
select gen_random_uuid()::text as qa_tag \gset
select 'qa-orphan/' || :'qa_tag' || '/arquivo.pdf' as qa_path \gset
select 'qa-orphan/' || :'qa_tag' || '/referenciado.pdf' as qa_referenced_path \gset
select gen_random_uuid()::text as qa_book_id \gset

insert into storage.objects (bucket_id,name,metadata)
values
  ('biblioteca-digital', :'qa_path', '{"size":128,"mimetype":"application/pdf"}'::jsonb),
  ('biblioteca-digital', :'qa_referenced_path', '{"size":128,"mimetype":"application/pdf"}'::jsonb);
insert into public.catalogo_livros (id,titulo,categoria,ativo)
values (:'qa_book_id','Livro QA objeto orfao','QA',true);

set local role authenticated;
select set_config('qa.orphan_path', :'qa_path', true);
select set_config('qa.referenced_path', :'qa_referenced_path', true);
select set_config('qa.book_id', :'qa_book_id', true);
select set_config('request.jwt.claims', '{"sub":"' || :'reader_user_id' || '","app_metadata":{"perfil":"leitor"}}', true);
do $$
begin
  begin
    perform public.biblioteca_iniciar_remocao_objeto_orfao(current_setting('qa.orphan_path'));
    raise exception 'O leitor iniciou uma remoção de Storage.';
  exception when insufficient_privilege then null;
  end;
end;
$$;

select set_config('request.jwt.claims', '{"sub":"' || :'biblioteca_user_id' || '","app_metadata":{"pode_biblioteca":true}}', true);
insert into public.biblioteca_acervo_digital (
  livro_id,titulo,nome_arquivo,storage_path,content_type,tamanho_bytes,sha256_hex
) values (
  current_setting('qa.book_id')::uuid,'Documento referenciado','referenciado.pdf',current_setting('qa.referenced_path'),'application/pdf',128,repeat('a',64)
);
do $$
declare v_id uuid; v_history jsonb;
begin
  v_id := public.biblioteca_iniciar_remocao_objeto_orfao(current_setting('qa.orphan_path'));
  perform set_config('qa.audit_id', v_id::text, true);
  v_history := public.biblioteca_listar_reparos_metadados_storage(100,0);
  if not exists (
    select 1 from jsonb_array_elements(v_history->'itens') item
    where item->>'id' = v_id::text and item->>'documento_id' is null
      and item->>'tipo_evento' = 'objeto_orfao_removido' and item->>'resultado' = 'em_andamento'
  ) then raise exception 'A tentativa de remoção não criou trilha pendente: %', v_history; end if;
  begin
    perform public.biblioteca_iniciar_remocao_objeto_orfao(current_setting('qa.referenced_path'));
    raise exception 'O RPC aceitou objeto referenciado como órfão.';
  exception when check_violation then null;
  end;
end;
$$;

reset role;
do $$
begin
  if not exists (select 1 from storage.objects where bucket_id = 'biblioteca-digital' and name = current_setting('qa.orphan_path')) then
    raise exception 'O RPC removeu o objeto sem chamar a API Storage.';
  end if;
  if not exists (
    select 1 from public.biblioteca_acervo_digital_auditoria_integridade
    where id = current_setting('qa.audit_id')::uuid and resultado = 'em_andamento'
      and tipo_evento = 'objeto_orfao_removido' and documento_id is null
  ) then raise exception 'A trilha pendente não foi preservada antes da chamada ao Storage.'; end if;
end;
$$;

rollback;
\echo Preparação da limpeza validada: RBAC, rechecagem de referência e trilha anterior à chamada da API Storage aprovados.
