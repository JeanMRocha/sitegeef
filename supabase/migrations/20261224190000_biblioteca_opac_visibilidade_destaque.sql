begin;

alter table public.catalogo_livros
  add column if not exists opac_visivel boolean not null default true,
  add column if not exists destaque_opac boolean not null default false;

alter table public.catalogo_livros
  drop constraint if exists catalogo_livros_destaque_opac_visivel_check;
alter table public.catalogo_livros
  add constraint catalogo_livros_destaque_opac_visivel_check
  check (not destaque_opac or opac_visivel);

create index if not exists catalogo_livros_destaque_opac_idx
  on public.catalogo_livros (lower(titulo), id)
  where ativo is true and opac_visivel is true and destaque_opac is true;

create or replace function public.library_set_work_opac_settings(
  p_obra_id uuid,
  p_opac_visivel boolean,
  p_destaque_opac boolean
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_opac_visivel boolean := coalesce(p_opac_visivel, false);
  v_destaque_opac boolean := coalesce(p_destaque_opac, false);
begin
  if auth.uid() is null or not public.has_system_permission('pode_biblioteca_operar') then
    raise insufficient_privilege using message = 'Permissão para operar a Biblioteca necessária.';
  end if;
  if p_obra_id is null then
    raise exception 'Obra inválida.' using errcode = '22023';
  end if;
  if not v_opac_visivel then v_destaque_opac := false; end if;
  update public.catalogo_livros livro
  set opac_visivel = v_opac_visivel,
      destaque_opac = v_destaque_opac,
      atualizado_em = now()
  from public.obras obra
  where obra.id = p_obra_id and livro.id = obra.livro_id;
  return found;
end;
$$;

revoke all on function public.library_set_work_opac_settings(uuid, boolean, boolean) from public, anon;
grant execute on function public.library_set_work_opac_settings(uuid, boolean, boolean) to authenticated;

create or replace function public.biblioteca_buscar_catalogo_visivel_avancada(
  p_busca text default null,
  p_titulo text default null,
  p_autor text default null,
  p_editora text default null,
  p_categoria text default null,
  p_isbn text default null,
  p_idioma text default null,
  p_serie text default null
)
returns setof uuid
language sql
stable
security invoker
set search_path = pg_catalog, public
as $$
  select livro.id
  from public.biblioteca_buscar_catalogo_avancada(
    p_busca, p_titulo, p_autor, p_editora, p_categoria, p_isbn, p_idioma, p_serie
  ) as resultado(livro_id)
  join public.catalogo_livros livro on livro.id = resultado.livro_id
  where livro.ativo is true and livro.opac_visivel is true;
$$;

revoke all on function public.biblioteca_buscar_catalogo_visivel_avancada(text, text, text, text, text, text, text, text) from public;
grant execute on function public.biblioteca_buscar_catalogo_visivel_avancada(text, text, text, text, text, text, text, text) to anon, authenticated, service_role;

create or replace function public.library_public_catalog_page(
  p_busca text default null,
  p_titulo text default null,
  p_autor text default null,
  p_editora text default null,
  p_categoria text default null,
  p_isbn text default null,
  p_idioma text default null,
  p_serie text default null,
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
      nullif(left(btrim(coalesce(p_busca, '')), 120), '') as busca,
      nullif(left(btrim(coalesce(p_titulo, '')), 120), '') as titulo,
      nullif(left(btrim(coalesce(p_autor, '')), 120), '') as autor,
      nullif(left(btrim(coalesce(p_editora, '')), 120), '') as editora,
      nullif(left(btrim(coalesce(p_categoria, '')), 120), '') as categoria,
      nullif(left(btrim(coalesce(p_isbn, '')), 120), '') as isbn,
      nullif(left(btrim(coalesce(p_idioma, '')), 120), '') as idioma,
      nullif(left(btrim(coalesce(p_serie, '')), 120), '') as serie,
      coalesce(p_somente_disponiveis, false) as somente_disponiveis
  ), correspondencias as materialized (
    select obra.id as obra_id, obra.titulo
    from public.obras obra
    join public.catalogo_livros livro on livro.id = obra.livro_id
    cross join parametros parametro
    where obra.ativo is true and livro.ativo is true and livro.opac_visivel is true
      and (
        (parametro.busca is null and parametro.titulo is null and parametro.autor is null
          and parametro.editora is null and parametro.categoria is null and parametro.isbn is null
          and parametro.idioma is null and parametro.serie is null)
        or exists (
          select 1 from public.biblioteca_buscar_catalogo_visivel_avancada(
            parametro.busca, parametro.titulo, parametro.autor, parametro.editora,
            parametro.categoria, parametro.isbn, parametro.idioma, parametro.serie
          ) resultado(livro_id) where resultado.livro_id = obra.livro_id
        )
      )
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

revoke all on function public.library_public_catalog_page(text, text, text, text, text, text, text, text, integer, integer, boolean) from public;
grant execute on function public.library_public_catalog_page(text, text, text, text, text, text, text, text, integer, integer, boolean) to anon, authenticated, service_role;

create or replace function public.library_admin_catalog_page_v2(
  p_page integer default 1,
  p_search text default null,
  p_sort text default 'titulo',
  p_direction text default 'asc',
  p_visibility text default 'todas',
  p_featured text default 'todas'
)
returns table (
  id uuid, titulo text, autor text, categoria text, publico text, isbn text,
  copias bigint, atualizado_em timestamptz, opac_visivel boolean,
  destaque_opac boolean, total bigint
)
language plpgsql
stable
security definer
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
    or p_direction not in ('asc', 'desc')
    or p_visibility not in ('todas', 'visiveis', 'ocultas')
    or p_featured not in ('todas', 'destacadas', 'nao_destacadas') then
    raise exception 'Filtro ou ordenação do catálogo inválido.' using errcode = '22023';
  end if;
  return query
  select obra.id, obra.titulo, obra.autor, obra.categoria, obra.publico,
    livro.isbn, exemplar_count.copias, livro.atualizado_em,
    livro.opac_visivel, livro.destaque_opac, count(*) over()::bigint
  from public.obras obra
  left join public.catalogo_livros livro on livro.id = obra.livro_id
  cross join lateral (select count(*)::bigint as copias from public.exemplares exemplar where exemplar.obra_id = obra.id) exemplar_count
  where obra.ativo is true
    and (v_search is null or concat_ws(' ', obra.titulo, obra.autor, livro.isbn) ilike
      '%' || replace(replace(replace(v_search, E'\\', E'\\\\'), '%', E'\\%'), '_', E'\\_') || '%' escape E'\\')
    and (p_visibility = 'todas' or (p_visibility = 'visiveis' and livro.opac_visivel) or (p_visibility = 'ocultas' and not livro.opac_visivel))
    and (p_featured = 'todas' or (p_featured = 'destacadas' and livro.destaque_opac) or (p_featured = 'nao_destacadas' and not livro.destaque_opac))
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

revoke all on function public.library_admin_catalog_page_v2(integer, text, text, text, text, text) from public, anon;
grant execute on function public.library_admin_catalog_page_v2(integer, text, text, text, text, text) to authenticated;

comment on column public.catalogo_livros.opac_visivel is 'Controla publicação no OPAC e na página pública de detalhe; não altera o estado administrativo nem feeds de intercâmbio.';
comment on column public.catalogo_livros.destaque_opac is 'Inclui a obra na seleção da página inicial, somente quando opac_visivel está ativo.';

commit;
