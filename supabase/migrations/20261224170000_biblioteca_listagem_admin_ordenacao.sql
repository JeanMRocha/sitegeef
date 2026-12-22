begin;

create or replace function public.library_admin_catalog_page(
  p_page integer default 1,
  p_search text default null,
  p_sort text default 'titulo',
  p_direction text default 'asc'
)
returns table (
  id uuid,
  titulo text,
  autor text,
  categoria text,
  publico text,
  isbn text,
  copias bigint,
  atualizado_em timestamptz,
  total bigint
)
language plpgsql stable security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_page integer := least(greatest(coalesce(p_page, 1), 1), 1000000);
  v_search text := nullif(btrim(p_search), '');
begin
  if auth.uid() is null or not public.can_access_library_module('biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  if p_sort is null or p_direction is null
    or p_sort not in ('titulo', 'isbn', 'exemplares', 'atualizado_em')
    or p_direction not in ('asc', 'desc') then
    raise exception 'Ordenação do catálogo inválida.' using errcode = '22023';
  end if;

  return query
  select obra.id, obra.titulo, obra.autor, obra.categoria, obra.publico,
    livro.isbn, exemplar_count.copias, livro.atualizado_em,
    count(*) over()::bigint
  from public.obras obra
  left join public.catalogo_livros livro on livro.id = obra.livro_id
  cross join lateral (
    select count(*)::bigint as copias
    from public.exemplares exemplar
    where exemplar.obra_id = obra.id
  ) exemplar_count
  where obra.ativo is true
    and (
      v_search is null
      or concat_ws(' ', obra.titulo, obra.autor, livro.isbn) ilike
        '%' || replace(replace(replace(v_search, E'\\', E'\\\\'), '%', E'\\%'), '_', E'\\_') || '%' escape E'\\'
    )
  order by
    case when p_sort = 'titulo' and p_direction = 'asc' then lower(obra.titulo) end asc,
    case when p_sort = 'titulo' and p_direction = 'desc' then lower(obra.titulo) end desc,
    case when p_sort = 'isbn' and p_direction = 'asc' then nullif(upper(btrim(livro.isbn)), '') end asc nulls last,
    case when p_sort = 'isbn' and p_direction = 'desc' then nullif(upper(btrim(livro.isbn)), '') end desc nulls last,
    case when p_sort = 'exemplares' and p_direction = 'asc' then exemplar_count.copias end asc,
    case when p_sort = 'exemplares' and p_direction = 'desc' then exemplar_count.copias end desc,
    case when p_sort = 'atualizado_em' and p_direction = 'asc' then livro.atualizado_em end asc nulls last,
    case when p_sort = 'atualizado_em' and p_direction = 'desc' then livro.atualizado_em end desc nulls last,
    lower(obra.titulo), obra.id
  limit 20 offset (v_page - 1) * 20;
end;
$$;

revoke all on function public.library_admin_catalog_page(integer, text, text, text) from public, anon;
grant execute on function public.library_admin_catalog_page(integer, text, text, text) to authenticated;

commit;
