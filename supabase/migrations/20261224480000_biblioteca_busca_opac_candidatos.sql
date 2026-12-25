begin;

create or replace function public.biblioteca_buscar_catalogo_avancada(
  p_busca text default null,
  p_titulo text default null,
  p_autor text default null,
  p_editora text default null,
  p_categoria text default null,
  p_isbn text default null,
  p_idioma text default null,
  p_serie text default null
)
returns setof uuid language sql stable security invoker
set search_path = pg_catalog, public, extensions
as $$
  with termos as (
    select left(btrim(coalesce(p_busca, '')), 120) as busca,
      left(btrim(coalesce(p_titulo, '')), 120) as titulo,
      left(btrim(coalesce(p_autor, '')), 120) as autor,
      left(btrim(coalesce(p_editora, '')), 120) as editora,
      left(btrim(coalesce(p_categoria, '')), 120) as categoria,
      left(btrim(coalesce(p_isbn, '')), 120) as isbn,
      left(btrim(coalesce(p_idioma, '')), 120) as idioma,
      left(btrim(coalesce(p_serie, '')), 120) as serie
  ), padroes as (
    select '%' || replace(replace(replace(busca, E'\\', E'\\\\'), '%', E'\\%'), '_', E'\\_') || '%' as busca_pattern,
      '%' || replace(replace(replace(titulo, E'\\', E'\\\\'), '%', E'\\%'), '_', E'\\_') || '%' as titulo_pattern,
      '%' || replace(replace(replace(autor, E'\\', E'\\\\'), '%', E'\\%'), '_', E'\\_') || '%' as autor_pattern,
      '%' || replace(replace(replace(editora, E'\\', E'\\\\'), '%', E'\\%'), '_', E'\\_') || '%' as editora_pattern,
      '%' || replace(replace(replace(categoria, E'\\', E'\\\\'), '%', E'\\%'), '_', E'\\_') || '%' as categoria_pattern,
      '%' || replace(replace(replace(isbn, E'\\', E'\\\\'), '%', E'\\%'), '_', E'\\_') || '%' as isbn_pattern,
      '%' || replace(replace(replace(idioma, E'\\', E'\\\\'), '%', E'\\%'), '_', E'\\_') || '%' as idioma_pattern,
      '%' || replace(replace(replace(serie, E'\\', E'\\\\'), '%', E'\\%'), '_', E'\\_') || '%' as serie_pattern,
      termos.* from termos
  ), candidatos_busca as (
    select livro.id
    from public.catalogo_livros livro cross join padroes termo
    where termo.busca <> '' and livro.ativo is true
      and (
        livro.titulo ilike termo.busca_pattern escape E'\\'
        or livro.autor ilike termo.busca_pattern escape E'\\'
        or livro.editora ilike termo.busca_pattern escape E'\\'
        or livro.categoria ilike termo.busca_pattern escape E'\\'
        or livro.isbn ilike termo.busca_pattern escape E'\\'
        or livro.idioma ilike termo.busca_pattern escape E'\\'
        or livro.serie ilike termo.busca_pattern escape E'\\'
        or (char_length(termo.busca) >= 4
          and position('%' in termo.busca) = 0 and position('_' in termo.busca) = 0 and position(E'\\' in termo.busca) = 0
          and ((livro.titulo % termo.busca and extensions.similarity(livro.titulo, termo.busca) >= 0.42)
            or (livro.autor % termo.busca and extensions.similarity(livro.autor, termo.busca) >= 0.42)
            or (livro.editora % termo.busca and extensions.similarity(livro.editora, termo.busca) >= 0.42)
            or (livro.categoria % termo.busca and extensions.similarity(livro.categoria, termo.busca) >= 0.42)
            or (livro.isbn % termo.busca and extensions.similarity(livro.isbn, termo.busca) >= 0.42)
            or (livro.idioma % termo.busca and extensions.similarity(livro.idioma, termo.busca) >= 0.42)
            or (livro.serie % termo.busca and extensions.similarity(livro.serie, termo.busca) >= 0.42)))
      )

    union

    select rel.livro_id
    from public.catalogo_livro_assuntos rel
    join public.catalogo_assuntos assunto on assunto.id = rel.assunto_id
    join public.catalogo_livros livro on livro.id = rel.livro_id and livro.ativo is true
    cross join padroes termo
    where termo.busca <> '' and (
      lower(assunto.nome) like lower(termo.busca_pattern) escape E'\\'
      or (char_length(termo.busca) >= 4 and position('%' in termo.busca) = 0 and position('_' in termo.busca) = 0 and position(E'\\' in termo.busca) = 0
        and lower(assunto.nome) % lower(termo.busca)
        and extensions.similarity(lower(assunto.nome), lower(termo.busca)) >= 0.42)
    )

    union

    select atribuido.livro_id
    from public.catalogo_livro_assuntos atribuido
    join public.catalogo_assunto_relacoes equivalente
      on equivalente.assunto_id = atribuido.assunto_id and equivalente.tipo = 'equivalente'
    join public.catalogo_assuntos termo_equivalente on termo_equivalente.id = equivalente.relacionado_id
    join public.catalogo_livros livro on livro.id = atribuido.livro_id and livro.ativo is true
    cross join padroes termo
    where termo.busca <> '' and (
      lower(termo_equivalente.nome) like lower(termo.busca_pattern) escape E'\\'
      or (char_length(termo.busca) >= 4 and position('%' in termo.busca) = 0 and position('_' in termo.busca) = 0 and position(E'\\' in termo.busca) = 0
        and lower(termo_equivalente.nome) % lower(termo.busca)
        and extensions.similarity(lower(termo_equivalente.nome), lower(termo.busca)) >= 0.42)
    )

    union

    select identificador.livro_id
    from public.catalogo_identificadores identificador
    join public.catalogo_livros livro on livro.id = identificador.livro_id and livro.ativo is true
    cross join padroes termo
    where termo.busca <> '' and (
      identificador.valor ilike termo.busca_pattern escape E'\\'
      or (char_length(termo.busca) >= 4 and position('%' in termo.busca) = 0 and position('_' in termo.busca) = 0 and position(E'\\' in termo.busca) = 0
        and identificador.valor % termo.busca
        and extensions.similarity(identificador.valor, termo.busca) >= 0.42)
    )

    union

    select valor.livro_id
    from public.catalogo_livro_campos_personalizados valor
    join public.catalogo_campos_personalizados campo on campo.id = valor.campo_id and campo.ativo and campo.exibir_no_opac
    join public.catalogo_livros livro on livro.id = valor.livro_id and livro.ativo is true
    cross join padroes termo
    where termo.busca <> '' and (
      valor.valor ilike termo.busca_pattern escape E'\\'
      or (char_length(termo.busca) >= 4 and position('%' in termo.busca) = 0 and position('_' in termo.busca) = 0 and position(E'\\' in termo.busca) = 0
        and valor.valor % termo.busca
        and extensions.similarity(valor.valor, termo.busca) >= 0.42)
    )
  )
  select livro.id
  from public.catalogo_livros livro cross join padroes termo
  where livro.ativo is true
    and (termo.busca <> '' or termo.titulo <> '' or termo.autor <> '' or termo.editora <> '' or termo.categoria <> '' or termo.isbn <> '' or termo.idioma <> '' or termo.serie <> '')
    and (termo.busca = '' or exists (select 1 from candidatos_busca candidato where candidato.id = livro.id))
    and (termo.titulo = '' or livro.titulo ilike termo.titulo_pattern escape E'\\')
    and (termo.autor = '' or livro.autor ilike termo.autor_pattern escape E'\\')
    and (termo.editora = '' or livro.editora ilike termo.editora_pattern escape E'\\')
    and (termo.categoria = '' or livro.categoria ilike termo.categoria_pattern escape E'\\'
      or exists (select 1 from public.catalogo_livro_assuntos rel join public.catalogo_assuntos assunto on assunto.id = rel.assunto_id where rel.livro_id = livro.id and assunto.nome ilike termo.categoria_pattern escape E'\\')
      or exists (select 1 from public.catalogo_livro_assuntos atribuido join public.catalogo_assunto_relacoes equivalente on equivalente.assunto_id = atribuido.assunto_id and equivalente.tipo = 'equivalente' join public.catalogo_assuntos termo_equivalente on termo_equivalente.id = equivalente.relacionado_id where atribuido.livro_id = livro.id and termo_equivalente.nome ilike termo.categoria_pattern escape E'\\'))
    and (termo.isbn = '' or livro.isbn ilike termo.isbn_pattern escape E'\\' or exists (select 1 from public.catalogo_identificadores identificador where identificador.livro_id = livro.id and identificador.valor ilike termo.isbn_pattern escape E'\\'))
    and (termo.idioma = '' or livro.idioma ilike termo.idioma_pattern escape E'\\')
    and (termo.serie = '' or livro.serie ilike termo.serie_pattern escape E'\\');
$$;

revoke all on function public.biblioteca_buscar_catalogo_avancada(text, text, text, text, text, text, text, text) from public;
grant execute on function public.biblioteca_buscar_catalogo_avancada(text, text, text, text, text, text, text, text) to anon, authenticated, service_role;

commit;
