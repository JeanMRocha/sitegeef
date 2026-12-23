begin;

alter table public.biblioteca_acervo_digital_auditoria_integridade
  drop constraint if exists biblioteca_acervo_audit_event_type_check;
alter table public.biblioteca_acervo_digital_auditoria_integridade
  add constraint biblioteca_acervo_audit_event_type_check
    check (tipo_evento in (
      'metadados_corrigidos','conteudo_restaurado','objeto_orfao_removido','documento_removido'
    ));

create or replace function public.biblioteca_iniciar_remocao_documento_digital(p_documento_id uuid)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_actor uuid := auth.uid();
  v_document public.biblioteca_acervo_digital%rowtype;
  v_audit_id uuid;
begin
  if v_actor is null or not public.has_system_permission('pode_biblioteca_operar') then
    raise insufficient_privilege using message = 'Permissão de operação da Biblioteca necessária.';
  end if;
  select * into v_document from public.biblioteca_acervo_digital
  where id = p_documento_id for update;
  if not found then raise no_data_found using message = 'Documento digital não encontrado.'; end if;

  insert into public.biblioteca_acervo_digital_auditoria_integridade (
    documento_id, storage_path, registrado_por, tipo_evento, resultado, valores_anteriores, valores_novos
  ) values (
    v_document.id, v_document.storage_path, v_actor, 'documento_removido', 'em_andamento',
    jsonb_build_object('sha256_hex', v_document.sha256_hex, 'tamanho_bytes', v_document.tamanho_bytes, 'content_type', v_document.content_type, 'ativo', v_document.ativo),
    jsonb_build_object('registro_removido', false, 'objeto_removido', false)
  ) returning id into v_audit_id;
  return v_audit_id;
end;
$$;

create or replace function public.biblioteca_finalizar_remocao_documento_digital(
  p_auditoria_id uuid,
  p_resultado text,
  p_registro_removido boolean,
  p_objeto_removido boolean
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_actor uuid := auth.uid();
begin
  if v_actor is null or not public.has_system_permission('pode_biblioteca_operar') then
    raise insufficient_privilege using message = 'Permissão de operação da Biblioteca necessária.';
  end if;
  if p_resultado not in ('concluido','falhou') then
    raise check_violation using message = 'Resultado de auditoria inválido.';
  end if;

  update public.biblioteca_acervo_digital_auditoria_integridade
  set resultado = p_resultado,
      valores_novos = jsonb_build_object('registro_removido', p_registro_removido, 'objeto_removido', p_objeto_removido)
  where id = p_auditoria_id and registrado_por = v_actor
    and tipo_evento = 'documento_removido' and resultado = 'em_andamento';
  if not found then raise no_data_found using message = 'Evento pendente de exclusão não encontrado.'; end if;
  return true;
end;
$$;

revoke all on function public.biblioteca_iniciar_remocao_documento_digital(uuid) from public, anon;
revoke all on function public.biblioteca_finalizar_remocao_documento_digital(uuid, text, boolean, boolean) from public, anon;
grant execute on function public.biblioteca_iniciar_remocao_documento_digital(uuid) to authenticated;
grant execute on function public.biblioteca_finalizar_remocao_documento_digital(uuid, text, boolean, boolean) to authenticated;

commit;
