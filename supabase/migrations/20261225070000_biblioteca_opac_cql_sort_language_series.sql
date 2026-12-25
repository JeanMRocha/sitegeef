begin;

create or replace function public.library_public_catalog_cql_page(
  p_ast jsonb,
  p_sort jsonb,
  p_pagina integer default 1,
  p_por_pagina integer default 24,
  p_somente_disponiveis boolean default false
)
returns table (obra_id uuid, total_count bigint)
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_sort jsonb := coalesce(p_sort, '[{"field":"title","direction":"asc"}]'::jsonb);
begin
  if jsonb_typeof(v_sort) <> 'array' then
    raise exception 'Ordenação CQL inválida.' using errcode = '22023';
  end if;
  if jsonb_array_length(v_sort) < 1 or jsonb_array_length(v_sort) > 3 then
    raise exception 'A ordenação CQL aceita de um a três índices.' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_array_elements(v_sort) sort_item(item)
    where jsonb_typeof(sort_item.item) <> 'object'
      or sort_item.item ->> 'field' is null
      or sort_item.item ->> 'field' not in ('title', 'author', 'publisher', 'language', 'series')
      or sort_item.item ->> 'direction' is null
      or sort_item.item ->> 'direction' not in ('asc', 'desc')
  ) then
    raise exception 'Índice ou direção de ordenação CQL inválidos.' using errcode = '22023';
  end if;
  if (select count(*) from jsonb_array_elements(v_sort))
    <> (select count(distinct sort_item.item ->> 'field') from jsonb_array_elements(v_sort) sort_item(item)) then
    raise exception 'Índices repetidos em sortBy.' using errcode = '22023';
  end if;

  return query
  with parametros as (
    select greatest(1, least(coalesce(p_pagina, 1), 100000)) as pagina,
      greatest(1, least(coalesce(p_por_pagina, 24), 100)) as por_pagina,
      coalesce(p_somente_disponiveis, false) as somente_disponiveis
  ), correspondencias as materialized (
    select obra.id as obra_id, obra.titulo, livro.autor, livro.editora, livro.idioma, livro.serie
    from public.obras obra
    join public.catalogo_livros livro on livro.id = obra.livro_id
    cross join parametros parametro
    where obra.ativo is true and livro.ativo is true and livro.opac_visivel is true
      and exists (select 1 from public.library_public_catalog_cql_ids(p_ast) ids(livro_id) where ids.livro_id = livro.id)
      and (not parametro.somente_disponiveis or exists (
        select 1 from public.exemplares exemplar
        left join public.biblioteca_situacoes_exemplares situacao on situacao.codigo = exemplar.situacao
        where exemplar.obra_id = obra.id and (
          (situacao.codigo is not null and situacao.ativo and not situacao.impede_emprestimo and not situacao.controlado_circulacao)
          or (situacao.codigo is null and exemplar.situacao = 'disponivel')
        )
      ))
  ), total as (select count(*)::bigint as total_count from correspondencias), pagina as (
    select correspondencia.obra_id, total.total_count
    from correspondencias correspondencia cross join total cross join parametros parametro
    order by
      case when v_sort -> 0 ->> 'field' = 'title' and v_sort -> 0 ->> 'direction' = 'asc' then lower(correspondencia.titulo) end asc nulls last,
      case when v_sort -> 0 ->> 'field' = 'title' and v_sort -> 0 ->> 'direction' = 'desc' then lower(correspondencia.titulo) end desc nulls last,
      case when v_sort -> 0 ->> 'field' = 'author' and v_sort -> 0 ->> 'direction' = 'asc' then lower(correspondencia.autor) end asc nulls last,
      case when v_sort -> 0 ->> 'field' = 'author' and v_sort -> 0 ->> 'direction' = 'desc' then lower(correspondencia.autor) end desc nulls last,
      case when v_sort -> 0 ->> 'field' = 'publisher' and v_sort -> 0 ->> 'direction' = 'asc' then lower(correspondencia.editora) end asc nulls last,
      case when v_sort -> 0 ->> 'field' = 'publisher' and v_sort -> 0 ->> 'direction' = 'desc' then lower(correspondencia.editora) end desc nulls last,
      case when v_sort -> 0 ->> 'field' = 'language' and v_sort -> 0 ->> 'direction' = 'asc' then lower(correspondencia.idioma) end asc nulls last,
      case when v_sort -> 0 ->> 'field' = 'language' and v_sort -> 0 ->> 'direction' = 'desc' then lower(correspondencia.idioma) end desc nulls last,
      case when v_sort -> 0 ->> 'field' = 'series' and v_sort -> 0 ->> 'direction' = 'asc' then lower(correspondencia.serie) end asc nulls last,
      case when v_sort -> 0 ->> 'field' = 'series' and v_sort -> 0 ->> 'direction' = 'desc' then lower(correspondencia.serie) end desc nulls last,
      case when v_sort -> 1 ->> 'field' = 'title' and v_sort -> 1 ->> 'direction' = 'asc' then lower(correspondencia.titulo) end asc nulls last,
      case when v_sort -> 1 ->> 'field' = 'title' and v_sort -> 1 ->> 'direction' = 'desc' then lower(correspondencia.titulo) end desc nulls last,
      case when v_sort -> 1 ->> 'field' = 'author' and v_sort -> 1 ->> 'direction' = 'asc' then lower(correspondencia.autor) end asc nulls last,
      case when v_sort -> 1 ->> 'field' = 'author' and v_sort -> 1 ->> 'direction' = 'desc' then lower(correspondencia.autor) end desc nulls last,
      case when v_sort -> 1 ->> 'field' = 'publisher' and v_sort -> 1 ->> 'direction' = 'asc' then lower(correspondencia.editora) end asc nulls last,
      case when v_sort -> 1 ->> 'field' = 'publisher' and v_sort -> 1 ->> 'direction' = 'desc' then lower(correspondencia.editora) end desc nulls last,
      case when v_sort -> 1 ->> 'field' = 'language' and v_sort -> 1 ->> 'direction' = 'asc' then lower(correspondencia.idioma) end asc nulls last,
      case when v_sort -> 1 ->> 'field' = 'language' and v_sort -> 1 ->> 'direction' = 'desc' then lower(correspondencia.idioma) end desc nulls last,
      case when v_sort -> 1 ->> 'field' = 'series' and v_sort -> 1 ->> 'direction' = 'asc' then lower(correspondencia.serie) end asc nulls last,
      case when v_sort -> 1 ->> 'field' = 'series' and v_sort -> 1 ->> 'direction' = 'desc' then lower(correspondencia.serie) end desc nulls last,
      case when v_sort -> 2 ->> 'field' = 'title' and v_sort -> 2 ->> 'direction' = 'asc' then lower(correspondencia.titulo) end asc nulls last,
      case when v_sort -> 2 ->> 'field' = 'title' and v_sort -> 2 ->> 'direction' = 'desc' then lower(correspondencia.titulo) end desc nulls last,
      case when v_sort -> 2 ->> 'field' = 'author' and v_sort -> 2 ->> 'direction' = 'asc' then lower(correspondencia.autor) end asc nulls last,
      case when v_sort -> 2 ->> 'field' = 'author' and v_sort -> 2 ->> 'direction' = 'desc' then lower(correspondencia.autor) end desc nulls last,
      case when v_sort -> 2 ->> 'field' = 'publisher' and v_sort -> 2 ->> 'direction' = 'asc' then lower(correspondencia.editora) end asc nulls last,
      case when v_sort -> 2 ->> 'field' = 'publisher' and v_sort -> 2 ->> 'direction' = 'desc' then lower(correspondencia.editora) end desc nulls last,
      case when v_sort -> 2 ->> 'field' = 'language' and v_sort -> 2 ->> 'direction' = 'asc' then lower(correspondencia.idioma) end asc nulls last,
      case when v_sort -> 2 ->> 'field' = 'language' and v_sort -> 2 ->> 'direction' = 'desc' then lower(correspondencia.idioma) end desc nulls last,
      case when v_sort -> 2 ->> 'field' = 'series' and v_sort -> 2 ->> 'direction' = 'asc' then lower(correspondencia.serie) end asc nulls last,
      case when v_sort -> 2 ->> 'field' = 'series' and v_sort -> 2 ->> 'direction' = 'desc' then lower(correspondencia.serie) end desc nulls last,
      lower(correspondencia.titulo), correspondencia.obra_id
    limit (select por_pagina from parametros)
    offset (select (pagina - 1) * por_pagina from parametros)
  )
  select pagina.obra_id, pagina.total_count from pagina
  union all
  select null::uuid, total.total_count from total where not exists (select 1 from pagina);
end;
$$;

revoke all on function public.library_public_catalog_cql_page(jsonb, jsonb, integer, integer, boolean) from public, anon, authenticated;
grant execute on function public.library_public_catalog_cql_page(jsonb, jsonb, integer, integer, boolean) to service_role;

commit;


