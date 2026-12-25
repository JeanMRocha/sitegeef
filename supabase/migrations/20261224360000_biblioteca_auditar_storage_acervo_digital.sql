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
      documento.criado_em as criado_em
    from public.biblioteca_acervo_digital documento
    where not exists (
      select 1 from storage.objects objeto
      where objeto.bucket_id = 'biblioteca-digital'
        and objeto.name = documento.storage_path
    )

    union all

    select
      'objeto_sem_referencia'::text as tipo,
      null::uuid as documento_id,
      objeto.name as storage_path,
      null::text as titulo,
      null::text as nome_arquivo,
      null::text as content_type,
      null::bigint as tamanho_bytes,
      case when objeto.metadata->>'size' ~ '^\d+$' then (objeto.metadata->>'size')::bigint else null end as tamanho_objeto_bytes,
      null::boolean as ativo,
      null::boolean as publicado,
      null::text as visibilidade,
      objeto.created_at as criado_em
    from storage.objects objeto
    where objeto.bucket_id = 'biblioteca-digital'
      and not exists (
        select 1 from public.biblioteca_acervo_digital documento
        where documento.storage_path = objeto.name
      )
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
        'criado_em', criado_em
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
