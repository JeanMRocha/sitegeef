begin;

create or replace function public.library_public_catalog_cql_ids(
  p_ast jsonb,
  p_depth integer default 0
)
returns setof uuid
language plpgsql
stable
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_type text;
  v_field text;
  v_value text;
  v_left uuid[];
  v_right uuid[];
begin
  if p_depth < 0 or p_depth > 10 or pg_column_size(p_ast) > 4096
    or jsonb_typeof(p_ast) <> 'object' then
    raise exception 'Consulta CQL inválida.' using errcode = '22023';
  end if;
  v_type := p_ast ->> 'type';
  if v_type = 'term' then
    v_field := p_ast ->> 'field';
    v_value := btrim(p_ast ->> 'value');
    if v_value is null or char_length(v_value) = 0 or char_length(v_value) > 120 then
      raise exception 'Valor CQL inválido.' using errcode = '22023';
    end if;
    if v_field is null or v_field not in ('anywhere', 'title', 'author', 'publisher', 'subject', 'isbn', 'language', 'series') then
      raise exception 'Campo CQL inválido.' using errcode = '22023';
    end if;
    return query
    select resultado.livro_id
    from public.biblioteca_buscar_catalogo_visivel_avancada(
      case when v_field = 'anywhere' then v_value end,
      case when v_field = 'title' then v_value end,
      case when v_field = 'author' then v_value end,
      case when v_field = 'publisher' then v_value end,
      case when v_field = 'subject' then v_value end,
      case when v_field = 'isbn' then v_value end,
      case when v_field = 'language' then v_value end,
      case when v_field = 'series' then v_value end
    ) as resultado(livro_id);
    return;
  end if;

  if v_type = 'and' or v_type = 'or' then
    select coalesce(array_agg(ids.livro_id), array[]::uuid[])
      into v_left from public.library_public_catalog_cql_ids(p_ast -> 'left', p_depth + 1) ids(livro_id);
    select coalesce(array_agg(ids.livro_id), array[]::uuid[])
      into v_right from public.library_public_catalog_cql_ids(p_ast -> 'right', p_depth + 1) ids(livro_id);
    if v_type = 'and' then
      return query select distinct value from unnest(v_left) as value where value = any(v_right);
    else
      return query select distinct value from unnest(v_left || v_right) as value;
    end if;
    return;
  end if;

  if v_type = 'not' then
    select coalesce(array_agg(ids.livro_id), array[]::uuid[])
      into v_left from public.library_public_catalog_cql_ids(p_ast -> 'expression', p_depth + 1) ids(livro_id);
    return query
      select livro.id from public.catalogo_livros livro
      where livro.ativo is true and livro.opac_visivel is true and not (livro.id = any(v_left));
    return;
  end if;

  raise exception 'Operador CQL inválido.' using errcode = '22023';
end;
$$;

create or replace function public.library_public_catalog_cql_page(
  p_ast jsonb,
  p_pagina integer default 1,
  p_por_pagina integer default 24,
  p_somente_disponiveis boolean default false
)
returns table (obra_id uuid, total_count bigint)
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  with parametros as (
    select greatest(1, least(coalesce(p_pagina, 1), 100000)) as pagina,
      greatest(1, least(coalesce(p_por_pagina, 24), 100)) as por_pagina,
      coalesce(p_somente_disponiveis, false) as somente_disponiveis
  ), correspondencias as materialized (
    select obra.id as obra_id, obra.titulo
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
    order by lower(correspondencia.titulo), correspondencia.obra_id
    limit (select por_pagina from parametros)
    offset (select (pagina - 1) * por_pagina from parametros)
  )
  select pagina.obra_id, pagina.total_count from pagina
  union all
  select null::uuid, total.total_count from total where not exists (select 1 from pagina);
$$;

revoke all on function public.library_public_catalog_cql_ids(jsonb, integer) from public, anon, authenticated;
grant execute on function public.library_public_catalog_cql_ids(jsonb, integer) to service_role;
revoke all on function public.library_public_catalog_cql_page(jsonb, integer, integer, boolean) from public, anon, authenticated;
grant execute on function public.library_public_catalog_cql_page(jsonb, integer, integer, boolean) to service_role;

commit;
