begin;

alter table public.biblioteca_acervo_digital_auditoria_integridade
  alter column documento_id drop not null,
  drop constraint if exists biblioteca_acervo_digital_auditoria_integrida_tipo_evento_check,
  drop constraint if exists biblioteca_acervo_digital_auditoria_integridade_tipo_evento_che,
  drop constraint if exists biblioteca_acervo_audit_event_type_check;

alter table public.biblioteca_acervo_digital_auditoria_integridade
  add constraint biblioteca_acervo_audit_event_type_check
    check (tipo_evento in ('metadados_corrigidos','conteudo_restaurado','objeto_orfao_removido'));

create or replace function public.biblioteca_iniciar_remocao_objeto_orfao(p_storage_path text)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, auth, storage
as $$
declare
  v_operador uuid := auth.uid();
  v_auditoria uuid;
begin
  if v_operador is null or not public.has_system_permission('pode_biblioteca_operar') then
    raise insufficient_privilege using message = 'Permissão de operação da Biblioteca necessária.';
  end if;
  if p_storage_path is null or length(p_storage_path) < 1 or length(p_storage_path) > 1024
    or p_storage_path like '/%' or position(chr(92) in p_storage_path) > 0
    or p_storage_path ~ '(^|/)(\.{1,2})(/|$)' then
    raise check_violation using message = 'Caminho inválido para remoção do objeto órfão.';
  end if;

  perform 1 from storage.objects
  where bucket_id = 'biblioteca-digital' and name = p_storage_path
  for update;
  if not found then raise no_data_found using message = 'O objeto não existe mais no Storage.'; end if;
  if exists (select 1 from public.biblioteca_acervo_digital where storage_path = p_storage_path) then
    raise check_violation using message = 'O objeto agora está referenciado no acervo e não pode ser removido como órfão.';
  end if;

  insert into public.biblioteca_acervo_digital_auditoria_integridade (
    documento_id, storage_path, registrado_por, tipo_evento, resultado, valores_anteriores, valores_novos
  ) values (
    null, p_storage_path, v_operador, 'objeto_orfao_removido', 'em_andamento',
    jsonb_build_object('bucket', 'biblioteca-digital', 'existia', true),
    jsonb_build_object('existia', false)
  ) returning id into v_auditoria;

  return v_auditoria;
end;
$$;

revoke all on function public.biblioteca_iniciar_remocao_objeto_orfao(text) from public, anon;
grant execute on function public.biblioteca_iniciar_remocao_objeto_orfao(text) to authenticated;

comment on function public.biblioteca_iniciar_remocao_objeto_orfao(text) is
  'Inicia remoção manual de um objeto comprovadamente órfão e cria trilha antes de chamar Storage.';

commit;
