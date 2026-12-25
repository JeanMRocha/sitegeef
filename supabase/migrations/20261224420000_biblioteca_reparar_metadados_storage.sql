begin;

create table if not exists public.biblioteca_acervo_digital_auditoria_integridade (
  id uuid primary key default gen_random_uuid(),
  documento_id uuid not null,
  storage_path text not null,
  registrado_por uuid not null references auth.users(id),
  valores_anteriores jsonb not null,
  valores_novos jsonb not null,
  registrado_em timestamptz not null default now()
);

create index if not exists biblioteca_acervo_digital_auditoria_integridade_documento_idx
  on public.biblioteca_acervo_digital_auditoria_integridade (documento_id, registrado_em desc);

alter table public.biblioteca_acervo_digital_auditoria_integridade enable row level security;
revoke all on public.biblioteca_acervo_digital_auditoria_integridade from public, anon, authenticated;
grant select, insert on public.biblioteca_acervo_digital_auditoria_integridade to service_role;

create or replace function public.biblioteca_reparar_metadados_storage(p_documento_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, auth, storage
as $$
declare
  v_documento public.biblioteca_acervo_digital%rowtype;
  v_objeto storage.objects%rowtype;
  v_tamanho bigint;
  v_mime text;
  v_anteriores jsonb;
  v_novos jsonb;
begin
  if auth.uid() is null or not public.has_system_permission('pode_biblioteca_operar') then
    raise insufficient_privilege using message = 'Permissão de operação da Biblioteca necessária.';
  end if;

  select * into v_documento
  from public.biblioteca_acervo_digital
  where id = p_documento_id
  for update;
  if not found then raise no_data_found using message = 'Documento digital não encontrado.'; end if;

  select * into v_objeto
  from storage.objects
  where bucket_id = 'biblioteca-digital' and name = v_documento.storage_path
  for share;
  if not found then raise no_data_found using message = 'O objeto não existe no Storage.'; end if;

  if coalesce(v_objeto.metadata->>'size', '') !~ '^\d{1,8}$' then
    raise check_violation using message = 'O Storage não forneceu um tamanho válido.';
  end if;
  v_tamanho := (v_objeto.metadata->>'size')::bigint;
  if v_tamanho < 1 or v_tamanho > 52428800 then
    raise check_violation using message = 'O tamanho informado pelo Storage está fora do limite de 50 MB.';
  end if;

  v_mime := lower(coalesce(v_objeto.metadata->>'mimetype', ''));
  if v_mime not in (
    'application/pdf', 'application/rtf', 'text/rtf', 'text/plain',
    'application/vnd.oasis.opendocument.text', 'application/vnd.oasis.opendocument.presentation',
    'application/vnd.oasis.opendocument.spreadsheet', 'application/msword',
    'application/vnd.ms-excel', 'application/vnd.ms-powerpoint', 'video/x-msvideo',
    'video/mpeg', 'video/mp4', 'video/x-matroska', 'video/x-ms-wmv', 'image/jpeg',
    'image/png', 'image/gif', 'audio/ogg', 'video/ogg', 'audio/mpeg', 'audio/x-ms-wma',
    'text/csv'
  ) then
    raise check_violation using message = 'O MIME informado pelo Storage não é permitido para o acervo digital.';
  end if;

  v_anteriores := jsonb_build_object('tamanho_bytes', v_documento.tamanho_bytes, 'content_type', v_documento.content_type);
  v_novos := jsonb_build_object('tamanho_bytes', v_tamanho, 'content_type', v_mime);
  if v_anteriores = v_novos then
    return jsonb_build_object('atualizado', false, 'valores', v_novos);
  end if;

  update public.biblioteca_acervo_digital
  set tamanho_bytes = v_tamanho, content_type = v_mime
  where id = p_documento_id;

  insert into public.biblioteca_acervo_digital_auditoria_integridade (
    documento_id, storage_path, registrado_por, valores_anteriores, valores_novos
  ) values (
    p_documento_id, v_documento.storage_path, auth.uid(), v_anteriores, v_novos
  );

  return jsonb_build_object('atualizado', true, 'valores_anteriores', v_anteriores, 'valores_novos', v_novos);
end;
$$;

revoke all on function public.biblioteca_reparar_metadados_storage(uuid) from public, anon;
grant execute on function public.biblioteca_reparar_metadados_storage(uuid) to authenticated;

comment on table public.biblioteca_acervo_digital_auditoria_integridade is
  'Trilha imutável de reparos manuais de tamanho e MIME do acervo digital, comparados aos metadados do objeto no Storage.';

commit;
