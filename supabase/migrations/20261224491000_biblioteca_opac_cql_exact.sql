begin;

create index if not exists catalogo_livros_opac_titulo_exact_idx
  on public.catalogo_livros (lower(btrim(titulo))) where ativo is true and opac_visivel is true;
create index if not exists catalogo_livros_opac_autor_exact_idx
  on public.catalogo_livros (lower(btrim(autor))) where ativo is true and opac_visivel is true;
create index if not exists catalogo_livros_opac_editora_exact_idx
  on public.catalogo_livros (lower(btrim(editora))) where ativo is true and opac_visivel is true;
create index if not exists catalogo_livros_opac_assunto_exact_idx
  on public.catalogo_livros (lower(btrim(categoria))) where ativo is true and opac_visivel is true;
create index if not exists catalogo_livros_opac_isbn_exact_idx
  on public.catalogo_livros (lower(btrim(isbn))) where ativo is true and opac_visivel is true;
create index if not exists catalogo_livros_opac_idioma_exact_idx
  on public.catalogo_livros (lower(btrim(idioma))) where ativo is true and opac_visivel is true;
create index if not exists catalogo_livros_opac_serie_exact_idx
  on public.catalogo_livros (lower(btrim(serie))) where ativo is true and opac_visivel is true;
create index if not exists catalogo_identificadores_isbn_exact_idx
  on public.catalogo_identificadores (lower(btrim(valor)), livro_id) where tipo = 'isbn';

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
  v_relation text;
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
    v_relation := coalesce(p_ast ->> 'relation', '=');
    if v_value is null or char_length(v_value) = 0 or char_length(v_value) > 120 then
      raise exception 'Valor CQL inválido.' using errcode = '22023';
    end if;
    if v_field is null or v_field not in ('anywhere', 'title', 'author', 'publisher', 'subject', 'isbn', 'language', 'series') then
      raise exception 'Campo CQL inválido.' using errcode = '22023';
    end if;
    if v_relation not in ('=', 'exact') then
      raise exception 'Relação CQL inválida.' using errcode = '22023';
    end if;

    if v_relation = 'exact' then
      return query
      select livro.id
      from public.catalogo_livros livro
      where livro.ativo is true and livro.opac_visivel is true and (
        (v_field = 'title' and lower(btrim(livro.titulo)) = lower(v_value))
        or (v_field = 'author' and (
          lower(btrim(livro.autor)) = lower(v_value)
          or exists (select 1 from public.catalogo_livro_autores rel
            join public.catalogo_autores autoridade on autoridade.id = rel.autor_id and autoridade.ativo
            where rel.livro_id = livro.id and autoridade.nome_normalizado = lower(v_value))
        ))
        or (v_field = 'publisher' and (
          lower(btrim(livro.editora)) = lower(v_value)
          or exists (select 1 from public.catalogo_editoras editora
            where editora.id = livro.editora_id and editora.ativo and editora.nome_normalizado = lower(v_value))
        ))
        or (v_field = 'isbn' and (
          lower(btrim(livro.isbn)) = lower(v_value)
          or exists (select 1 from public.catalogo_identificadores identificador
            where identificador.livro_id = livro.id and identificador.tipo = 'isbn'
              and lower(btrim(identificador.valor)) = lower(v_value))
        ))
        or (v_field = 'language' and (
          lower(btrim(livro.idioma)) = lower(v_value)
          or exists (select 1 from public.catalogo_idiomas idioma
            where idioma.id = livro.idioma_id and idioma.ativo and idioma.nome_normalizado = lower(v_value))
        ))
        or (v_field = 'series' and (
          lower(btrim(livro.serie)) = lower(v_value)
          or exists (select 1 from public.catalogo_series serie
            where serie.id = livro.serie_id and serie.ativo and serie.nome_normalizado = lower(v_value))
        ))
        or (v_field = 'subject' and (
          lower(btrim(livro.categoria)) = lower(v_value)
          or exists (
            select 1 from public.catalogo_livro_assuntos rel
            join public.catalogo_assuntos assunto on assunto.id = rel.assunto_id
            where rel.livro_id = livro.id and assunto.ativo and assunto.nome_normalizado = lower(v_value)
          )
          or exists (
            select 1 from public.catalogo_livro_assuntos atribuido
            join public.catalogo_assunto_relacoes equivalente
              on equivalente.assunto_id = atribuido.assunto_id and equivalente.tipo = 'equivalente'
            join public.catalogo_assuntos termo_equivalente on termo_equivalente.id = equivalente.relacionado_id
            where atribuido.livro_id = livro.id and termo_equivalente.ativo
              and termo_equivalente.nome_normalizado = lower(v_value)
          )
        ))
        or (v_field = 'anywhere' and (
          lower(btrim(livro.titulo)) = lower(v_value)
          or lower(btrim(livro.autor)) = lower(v_value)
          or exists (select 1 from public.catalogo_livro_autores rel
            join public.catalogo_autores autoridade on autoridade.id = rel.autor_id and autoridade.ativo
            where rel.livro_id = livro.id and autoridade.nome_normalizado = lower(v_value))
          or lower(btrim(livro.editora)) = lower(v_value)
          or exists (select 1 from public.catalogo_editoras editora
            where editora.id = livro.editora_id and editora.ativo and editora.nome_normalizado = lower(v_value))
          or lower(btrim(livro.categoria)) = lower(v_value)
          or lower(btrim(livro.isbn)) = lower(v_value)
          or lower(btrim(livro.idioma)) = lower(v_value)
          or exists (select 1 from public.catalogo_idiomas idioma
            where idioma.id = livro.idioma_id and idioma.ativo and idioma.nome_normalizado = lower(v_value))
          or lower(btrim(livro.serie)) = lower(v_value)
          or exists (select 1 from public.catalogo_series serie
            where serie.id = livro.serie_id and serie.ativo and serie.nome_normalizado = lower(v_value))
          or exists (select 1 from public.catalogo_identificadores identificador
            where identificador.livro_id = livro.id and identificador.tipo = 'isbn'
              and lower(btrim(identificador.valor)) = lower(v_value))
          or exists (select 1 from public.catalogo_livro_assuntos rel
            join public.catalogo_assuntos assunto on assunto.id = rel.assunto_id
            where rel.livro_id = livro.id and assunto.ativo and assunto.nome_normalizado = lower(v_value))
          or exists (select 1 from public.catalogo_livro_assuntos atribuido
            join public.catalogo_assunto_relacoes equivalente
              on equivalente.assunto_id = atribuido.assunto_id and equivalente.tipo = 'equivalente'
            join public.catalogo_assuntos termo_equivalente on termo_equivalente.id = equivalente.relacionado_id
            where atribuido.livro_id = livro.id and termo_equivalente.ativo
              and termo_equivalente.nome_normalizado = lower(v_value))
          or exists (select 1 from public.catalogo_livro_campos_personalizados valor
            join public.catalogo_campos_personalizados campo
              on campo.id = valor.campo_id and campo.ativo and campo.exibir_no_opac
            where valor.livro_id = livro.id and lower(btrim(valor.valor)) = lower(v_value))
        ))
      );
      return;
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

revoke all on function public.library_public_catalog_cql_ids(jsonb, integer) from public, anon, authenticated;
grant execute on function public.library_public_catalog_cql_ids(jsonb, integer) to service_role;

commit;
