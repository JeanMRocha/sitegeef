begin;

drop policy if exists exemplares_public_available_select on public.exemplares;
revoke select on public.exemplares from anon;

create or replace function public.biblioteca_buscar_catalogo_publico_paginado_com_disponibilidade(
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
    select
      greatest(1, least(coalesce(p_pagina, 1), 100000)) as pagina,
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
    where obra.ativo is true
      and livro.ativo is true
      and (
        parametro.busca is null and parametro.titulo is null and parametro.autor is null
        and parametro.editora is null and parametro.categoria is null and parametro.isbn is null
        and parametro.idioma is null and parametro.serie is null
        or exists (
          select 1
          from public.biblioteca_buscar_catalogo_avancada(
            parametro.busca, parametro.titulo, parametro.autor, parametro.editora,
            parametro.categoria, parametro.isbn, parametro.idioma, parametro.serie
          ) as resultado(livro_id)
          where resultado.livro_id = obra.livro_id
        )
      )
      and (
        not parametro.somente_disponiveis
        or exists (
          select 1
          from public.exemplares exemplar
          left join public.biblioteca_situacoes_exemplares situacao
            on situacao.codigo = exemplar.situacao
          where exemplar.obra_id = obra.id
            and (
              (situacao.codigo is not null and situacao.ativo
                and not situacao.impede_emprestimo and not situacao.controlado_circulacao)
              or (situacao.codigo is null and exemplar.situacao = 'disponivel')
            )
        )
      )
  ), total as (
    select count(*)::bigint as total_count from correspondencias
  ), pagina as (
    select correspondencia.obra_id, total.total_count
    from correspondencias correspondencia
    cross join total
    cross join parametros parametro
    order by lower(correspondencia.titulo), correspondencia.obra_id
    limit (select por_pagina from parametros)
    offset (select (pagina - 1) * por_pagina from parametros)
  )
  select pagina.obra_id, pagina.total_count from pagina
  union all
  select null::uuid, total.total_count
  from total
  where not exists (select 1 from pagina);
$$;

revoke all on function public.biblioteca_buscar_catalogo_publico_paginado_com_disponibilidade(text, text, text, text, text, text, text, text, integer, integer, boolean) from public;
grant execute on function public.biblioteca_buscar_catalogo_publico_paginado_com_disponibilidade(text, text, text, text, text, text, text, text, integer, integer, boolean) to anon, authenticated, service_role;

comment on function public.biblioteca_buscar_catalogo_publico_paginado_com_disponibilidade(text, text, text, text, text, text, text, text, integer, integer, boolean) is
  'Busca obras ativas no OPAC e, quando solicitado, inclui somente obras com ao menos um exemplar em situação ativa e liberada para empréstimo.';

commit;
