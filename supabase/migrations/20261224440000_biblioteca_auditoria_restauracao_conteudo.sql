begin;

alter table public.biblioteca_acervo_digital_auditoria_integridade
  add column if not exists tipo_evento text not null default 'metadados_corrigidos'
    check (tipo_evento in ('metadados_corrigidos','conteudo_restaurado')),
  add column if not exists resultado text not null default 'concluido'
    check (resultado in ('em_andamento','concluido','falhou'));

grant update on public.biblioteca_acervo_digital_auditoria_integridade to service_role;

create or replace function public.biblioteca_listar_reparos_metadados_storage(
  p_limite integer default 25,
  p_deslocamento integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_total bigint;
  v_itens jsonb;
begin
  if auth.uid() is null or not public.has_system_permission('pode_biblioteca_operar') then
    raise insufficient_privilege using message = 'Permissão de operação da Biblioteca necessária.';
  end if;
  if p_limite is null or p_limite < 1 or p_limite > 100 then
    raise check_violation using message = 'O limite deve estar entre 1 e 100.';
  end if;
  if p_deslocamento is null or p_deslocamento < 0 then
    raise check_violation using message = 'O deslocamento não pode ser negativo.';
  end if;

  select count(*) into v_total from public.biblioteca_acervo_digital_auditoria_integridade;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', auditoria.id,
    'documento_id', auditoria.documento_id,
    'storage_path', auditoria.storage_path,
    'registrado_por', auditoria.registrado_por,
    'valores_anteriores', auditoria.valores_anteriores,
    'valores_novos', auditoria.valores_novos,
    'tipo_evento', auditoria.tipo_evento,
    'resultado', auditoria.resultado,
    'registrado_em', auditoria.registrado_em
  ) order by auditoria.registrado_em desc, auditoria.id desc), '[]'::jsonb)
  into v_itens
  from (
    select *
    from public.biblioteca_acervo_digital_auditoria_integridade
    order by registrado_em desc, id desc
    limit p_limite offset p_deslocamento
  ) auditoria;

  return jsonb_build_object('total', v_total, 'limite', p_limite, 'deslocamento', p_deslocamento, 'itens', v_itens);
end;
$$;

commit;
