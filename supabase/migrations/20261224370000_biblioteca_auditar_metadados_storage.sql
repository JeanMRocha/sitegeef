begin;

create or replace function public.biblioteca_auditar_storage_acervo_digital(
  p_limite integer default 25,
  p_deslocamento integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public, auth, storage
as $$
declare
  v_total bigint;
  v_por_tipo jsonb;
  v_itens jsonb;
begin
  if not public.can_access_library_module('biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  if p_limite is null or p_limite < 1 or p_limite > 100 then
    raise check_violation using message = 'O limite deve estar entre 1 e 100.';
  end if;
  if p_deslocamento is null or p_deslocamento < 0 then
    raise check_violation using message = 'O deslocamento não pode ser negativo.';
  end if;

  with problemas as (
    select
      'referencia_sem_objeto'::text as tipo,
      documento.id as documento_id,
      documento.storage_path,
      documento.titulo,
      documento.nome_arquivo,
      documento.content_type,
      documento.tamanho_bytes,
      null::bigint as tamanho_objeto_bytes,
      documento.ativo,
      documento.publicado,
      documento.visibilidade,
      documento.criado_em as criado_em,
      '{}'::text[] as campos_divergentes
    from public.biblioteca_acervo_digital documento
    where not exists (
      select 1 from storage.objects objeto
      where objeto.bucket_id = 'biblioteca-digital'
        and objeto.name = documento.storage_path
    )

    union all

    select
      'objeto_sem_referencia'::text,
      null::uuid,
      objeto.name,
      null::text,
      null::text,
      null::text,
      null::bigint,
      case when objeto.metadata->>'size' ~ '^\d{1,18}$' then (objeto.metadata->>'size')::bigint else null end,
      null::boolean,
      null::boolean,
      null::text,
      objeto.created_at,
      '{}'::text[]
    from storage.objects objeto
    where objeto.bucket_id = 'biblioteca-digital'
      and not exists (
        select 1 from public.biblioteca_acervo_digital documento
        where documento.storage_path = objeto.name
      )

    union all

    select
      'metadados_divergentes'::text,
      documento.id,
      documento.storage_path,
      documento.titulo,
      documento.nome_arquivo,
      documento.content_type,
      documento.tamanho_bytes,
      case when objeto.metadata->>'size' ~ '^\d{1,18}$' then (objeto.metadata->>'size')::bigint else null end,
      documento.ativo,
      documento.publicado,
      documento.visibilidade,
      objeto.created_at,
      array_remove(array[
        case when objeto.metadata->>'size' ~ '^\d{1,18}$' and (objeto.metadata->>'size')::bigint <> documento.tamanho_bytes then 'tamanho_bytes' end,
        case when objeto.metadata->>'mimetype' is not null and objeto.metadata->>'mimetype' <> documento.content_type then 'content_type' end
      ], null)::text[]
    from public.biblioteca_acervo_digital documento
    join storage.objects objeto
      on objeto.bucket_id = 'biblioteca-digital'
      and objeto.name = documento.storage_path
    where (objeto.metadata->>'size' ~ '^\d{1,18}$' and (objeto.metadata->>'size')::bigint <> documento.tamanho_bytes)
       or (objeto.metadata->>'mimetype' is not null and objeto.metadata->>'mimetype' <> documento.content_type)
  ), contagem as (
    select tipo, count(*)::bigint as quantidade
    from problemas group by tipo
  ), pagina as (
    select * from problemas
    order by tipo, storage_path, documento_id
    limit p_limite offset p_deslocamento
  )
  select
    (select coalesce(sum(quantidade), 0) from contagem),
    coalesce((select jsonb_object_agg(tipo, quantidade) from contagem), '{}'::jsonb),
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'tipo', tipo,
        'documento_id', documento_id,
        'storage_path', storage_path,
        'titulo', titulo,
        'nome_arquivo', nome_arquivo,
        'content_type', content_type,
        'tamanho_bytes', tamanho_bytes,
        'tamanho_objeto_bytes', tamanho_objeto_bytes,
        'ativo', ativo,
        'publicado', publicado,
        'visibilidade', visibilidade,
        'criado_em', criado_em,
        'campos_divergentes', campos_divergentes
      ) order by tipo, storage_path, documento_id)
      from pagina
    ), '[]'::jsonb)
  into v_total, v_por_tipo, v_itens;

  return jsonb_build_object(
    'total', v_total,
    'por_tipo', v_por_tipo,
    'limite', p_limite,
    'deslocamento', p_deslocamento,
    'itens', v_itens
  );
end;
$$;

revoke all on function public.biblioteca_auditar_storage_acervo_digital(integer, integer) from public, anon;
grant execute on function public.biblioteca_auditar_storage_acervo_digital(integer, integer) to authenticated;

commit;
