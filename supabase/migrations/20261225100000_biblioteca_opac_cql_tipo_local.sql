begin;

create or replace function public.library_public_catalog_cql_field_values(
  p_livro_id uuid,
  p_field text
)
returns setof text
language sql
stable
security invoker
set search_path = pg_catalog, public
as $$
  with livro as materialized (
    select * from public.catalogo_livros
    where id = p_livro_id and ativo is true and opac_visivel is true
  )
  select livro.titulo from livro where p_field in ('anywhere', 'title') and nullif(btrim(livro.titulo), '') is not null
  union all
  select livro.autor from livro where p_field in ('anywhere', 'author') and nullif(btrim(livro.autor), '') is not null
  union all
  select autor.nome from public.catalogo_livro_autores rel
  join public.catalogo_autores autor on autor.id = rel.autor_id and autor.ativo
  join livro on livro.id = rel.livro_id where p_field in ('anywhere', 'author')
  union all
  select livro.editora from livro where p_field in ('anywhere', 'publisher') and nullif(btrim(livro.editora), '') is not null
  union all
  select editora.nome from livro join public.catalogo_editoras editora
    on editora.id = livro.editora_id and editora.ativo
  where p_field in ('anywhere', 'publisher')
  union all
  select livro.categoria from livro where p_field in ('anywhere', 'subject') and nullif(btrim(livro.categoria), '') is not null
  union all
  select assunto.nome from public.catalogo_livro_assuntos rel
  join public.catalogo_assuntos assunto on assunto.id = rel.assunto_id and assunto.ativo
  join livro on livro.id = rel.livro_id where p_field in ('anywhere', 'subject')
  union all
  select equivalente.nome from public.catalogo_livro_assuntos atribuido
  join public.catalogo_assunto_relacoes rel on rel.assunto_id = atribuido.assunto_id and rel.tipo = 'equivalente'
  join public.catalogo_assuntos equivalente on equivalente.id = rel.relacionado_id and equivalente.ativo
  join livro on livro.id = atribuido.livro_id where p_field in ('anywhere', 'subject')
  union all
  select livro.isbn from livro where p_field in ('anywhere', 'isbn') and nullif(btrim(livro.isbn), '') is not null
  union all
  select identificador.valor from public.catalogo_identificadores identificador
  join livro on livro.id = identificador.livro_id
  where p_field in ('anywhere', 'isbn') and identificador.tipo = 'isbn'
  union all
  select livro.idioma from livro where p_field in ('anywhere', 'language') and nullif(btrim(livro.idioma), '') is not null
  union all
  select idioma.nome from livro join public.catalogo_idiomas idioma
    on idioma.id = livro.idioma_id and idioma.ativo
  where p_field in ('anywhere', 'language')
  union all
  select livro.serie from livro where p_field in ('anywhere', 'series') and nullif(btrim(livro.serie), '') is not null
  union all
  select serie.nome from livro join public.catalogo_series serie
    on serie.id = livro.serie_id and serie.ativo
  where p_field in ('anywhere', 'series')
  union all
  select valor.valor from public.catalogo_livro_campos_personalizados valor
  join public.catalogo_campos_personalizados campo
    on campo.id = valor.campo_id and campo.ativo and campo.exibir_no_opac
  join livro on livro.id = valor.livro_id
  where p_field = 'anywhere' and nullif(btrim(valor.valor), '') is not null
  union all
  select livro.edicao from livro where p_field = 'edition' and nullif(btrim(livro.edicao), '') is not null
  union all
  select livro.ano_publicacao::text from livro where p_field = 'publication_year' and livro.ano_publicacao is not null
  union all
  select livro.classificacao from livro where p_field = 'classification' and nullif(btrim(livro.classificacao), '') is not null
  union all
  select livro.local_publicacao from livro where p_field = 'publication_place' and nullif(btrim(livro.local_publicacao), '') is not null
  union all
  select livro.tipo_material from livro where p_field = 'resource_type' and nullif(btrim(livro.tipo_material), '') is not null;
$$;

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
  v_left_ast jsonb;
  v_right_ast jsonb;
  v_left_value text;
  v_right_value text;
  v_distance_comparison text;
  v_distance integer;
  v_ordered boolean;
  v_livro_id uuid;
  v_text text;
  v_tokens text[];
  v_left_position integer;
  v_right_position integer;
  v_delta integer;
  v_matches boolean;
  v_terms text[];
  v_term text;
  v_candidates uuid[];
  v_window_size integer;
  v_window_start integer;
  v_window_end integer;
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
    if v_field is null or v_field not in ('anywhere', 'title', 'author', 'publisher', 'subject', 'isbn', 'language', 'series', 'edition', 'publication_year', 'classification', 'publication_place', 'resource_type') then
      raise exception 'Campo CQL inválido.' using errcode = '22023';
    end if;
    if v_relation not in ('=', 'exact') then
      raise exception 'Relação CQL inválida.' using errcode = '22023';
    end if;
    if v_field in ('edition', 'publication_year', 'classification', 'publication_place', 'resource_type') then
      if v_relation = 'exact' then
        return query select livro.id from public.catalogo_livros livro
        where livro.ativo is true and livro.opac_visivel is true and (
          (v_field = 'edition' and lower(btrim(livro.edicao)) = lower(v_value))
          or (v_field = 'publication_year' and livro.ano_publicacao::text = v_value)
          or (v_field = 'classification' and lower(btrim(livro.classificacao)) = lower(v_value))
          or (v_field = 'publication_place' and lower(btrim(livro.local_publicacao)) = lower(v_value))
          or (v_field = 'resource_type' and lower(btrim(livro.tipo_material)) = lower(v_value))
        );
      else
        return query select livro.id from public.catalogo_livros livro
        where livro.ativo is true and livro.opac_visivel is true and (
          (v_field = 'edition' and lower(livro.edicao) like '%' || lower(v_value) || '%')
          or (v_field = 'publication_year' and livro.ano_publicacao::text like '%' || v_value || '%')
          or (v_field = 'classification' and lower(livro.classificacao) like '%' || lower(v_value) || '%')
          or (v_field = 'publication_place' and lower(livro.local_publicacao) like '%' || lower(v_value) || '%')
          or (v_field = 'resource_type' and lower(livro.tipo_material) like '%' || lower(v_value) || '%')
        );
      end if;
      return;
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
          or exists (select 1 from public.catalogo_livro_assuntos rel
            join public.catalogo_assuntos assunto on assunto.id = rel.assunto_id
            where rel.livro_id = livro.id and assunto.ativo and assunto.nome_normalizado = lower(v_value))
          or exists (select 1 from public.catalogo_livro_assuntos atribuido
            join public.catalogo_assunto_relacoes equivalente
              on equivalente.assunto_id = atribuido.assunto_id and equivalente.tipo = 'equivalente'
            join public.catalogo_assuntos termo_equivalente on termo_equivalente.id = equivalente.relacionado_id
            where atribuido.livro_id = livro.id and termo_equivalente.ativo
              and termo_equivalente.nome_normalizado = lower(v_value))
        ))
        or (v_field = 'anywhere' and (
          lower(btrim(livro.titulo)) = lower(v_value) or lower(btrim(livro.autor)) = lower(v_value)
          or exists (select 1 from public.catalogo_livro_autores rel
            join public.catalogo_autores autoridade on autoridade.id = rel.autor_id and autoridade.ativo
            where rel.livro_id = livro.id and autoridade.nome_normalizado = lower(v_value))
          or lower(btrim(livro.editora)) = lower(v_value)
          or exists (select 1 from public.catalogo_editoras editora
            where editora.id = livro.editora_id and editora.ativo and editora.nome_normalizado = lower(v_value))
          or lower(btrim(livro.categoria)) = lower(v_value) or lower(btrim(livro.isbn)) = lower(v_value)
          or lower(btrim(livro.idioma)) = lower(v_value) or lower(btrim(livro.serie)) = lower(v_value)
          or exists (select 1 from public.catalogo_idiomas idioma
            where idioma.id = livro.idioma_id and idioma.ativo and idioma.nome_normalizado = lower(v_value))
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

  if v_type = 'adjacent' then
    v_field := p_ast ->> 'field';
    if v_field is null or v_field not in ('anywhere', 'title', 'author', 'publisher', 'subject', 'isbn', 'language', 'series', 'edition', 'publication_year', 'classification', 'publication_place', 'resource_type')
      or jsonb_typeof(p_ast -> 'values') is distinct from 'array' then
      raise exception 'Consulta adj inválida.' using errcode = '22023';
    end if;
    if jsonb_array_length(p_ast -> 'values') < 1 or jsonb_array_length(p_ast -> 'values') > 8 then
      raise exception 'adj aceita de uma a oito palavras.' using errcode = '22023';
    end if;
    select array_agg(value order by ordinality) into v_terms
    from jsonb_array_elements_text(p_ast -> 'values') with ordinality as term(value, ordinality);
    if cardinality(v_terms) < 1 or exists (
      select 1 from unnest(v_terms) term
      where char_length(term) = 0 or char_length(term) > 120 or term !~ '^[[:alnum:]]+'
        or term ~ '[^[:alnum:]]'
    ) then
      raise exception 'adj aceita somente palavras simples.' using errcode = '22023';
    end if;

    v_candidates := null;
    foreach v_term in array v_terms
    loop
      select coalesce(array_agg(ids.livro_id), array[]::uuid[]) into v_left
      from public.library_public_catalog_cql_ids(
        jsonb_build_object('type', 'term', 'field', v_field, 'value', v_term), p_depth + 1
      ) ids(livro_id);
      if v_candidates is null then
        v_candidates := v_left;
      else
        select coalesce(array_agg(candidate), array[]::uuid[]) into v_candidates
        from unnest(v_candidates) candidate where candidate = any(v_left);
      end if;
      if cardinality(v_candidates) = 0 then return; end if;
    end loop;

    for v_livro_id in
      select livro.id from public.catalogo_livros livro
      where livro.ativo is true and livro.opac_visivel is true and livro.id = any(v_candidates)
    loop
      v_matches := false;
      for v_text in select public.library_public_catalog_cql_field_values(v_livro_id, v_field)
      loop
        select array_agg(token order by ordinality) into v_tokens
        from regexp_split_to_table(lower(v_text), '[^[:alnum:]]+') with ordinality as split(token, ordinality)
        where token <> '';
        for v_window_start in 1..coalesce(cardinality(v_tokens), 0)
        loop
          if v_window_start + cardinality(v_terms) - 1 > cardinality(v_tokens) then continue; end if;
          v_matches := true;
          for v_left_position in 1..cardinality(v_terms)
          loop
            if v_tokens[v_window_start + v_left_position - 1] <> lower(v_terms[v_left_position]) then
              v_matches := false;
              exit;
            end if;
          end loop;
          if v_matches then exit; end if;
        end loop;
        if v_matches then exit; end if;
      end loop;
      if v_matches then return next v_livro_id; end if;
    end loop;
    return;
  end if;
  if v_type = 'allWindow' then
    v_field := p_ast ->> 'field';
    if v_field is null or v_field not in ('anywhere', 'title', 'author', 'publisher', 'subject', 'isbn', 'language', 'series', 'edition', 'publication_year', 'classification', 'publication_place', 'resource_type')
      or jsonb_typeof(p_ast -> 'values') is distinct from 'array' then
      raise exception 'Consulta all/windowSize inválida.' using errcode = '22023';
    end if;
    if jsonb_array_length(p_ast -> 'values') < 2 or jsonb_array_length(p_ast -> 'values') > 8
      or p_ast ->> 'windowSize' is null or length(p_ast ->> 'windowSize') not between 1 and 2
      or translate(p_ast ->> 'windowSize', '0123456789', '') <> '' then
      raise exception 'Consulta all/windowSize inválida.' using errcode = '22023';
    end if;
    v_window_size := (p_ast ->> 'windowSize')::integer;
    if v_window_size < 1 or v_window_size > 20 then
      raise exception 'windowSize aceita valores entre 1 e 20.' using errcode = '22023';
    end if;
    select array_agg(value order by ordinality) into v_terms
    from jsonb_array_elements_text(p_ast -> 'values') with ordinality as term(value, ordinality);
    if cardinality(v_terms) < 2 or exists (
      select 1 from unnest(v_terms) term
      where char_length(term) = 0 or char_length(term) > 120 or term !~ '^[[:alnum:]]+'
        or term ~ '[^[:alnum:]]'
    ) then
      raise exception 'all/windowSize aceita de duas a oito palavras simples.' using errcode = '22023';
    end if;

    v_candidates := null;
    foreach v_term in array v_terms
    loop
      select coalesce(array_agg(ids.livro_id), array[]::uuid[])
        into v_left
      from public.library_public_catalog_cql_ids(
        jsonb_build_object('type', 'term', 'field', v_field, 'value', v_term), p_depth + 1
      ) ids(livro_id);
      if v_candidates is null then
        v_candidates := v_left;
      else
        select coalesce(array_agg(candidate), array[]::uuid[])
          into v_candidates
        from unnest(v_candidates) candidate
        where candidate = any(v_left);
      end if;
      if cardinality(v_candidates) = 0 then return; end if;
    end loop;

    for v_livro_id in
      select livro.id from public.catalogo_livros livro
      where livro.ativo is true and livro.opac_visivel is true and livro.id = any(v_candidates)
    loop
      v_matches := false;
      for v_text in select public.library_public_catalog_cql_field_values(v_livro_id, v_field)
      loop
        select array_agg(token order by ordinality) into v_tokens
        from regexp_split_to_table(lower(v_text), '[^[:alnum:]]+') with ordinality as split(token, ordinality)
        where token <> '';
        for v_window_start in 1..coalesce(cardinality(v_tokens), 0)
        loop
          v_window_end := least(cardinality(v_tokens), v_window_start + v_window_size - 1);
          v_matches := true;
          foreach v_term in array v_terms
          loop
            if not exists (
              select 1 from generate_subscripts(v_tokens, 1) as token_position(idx)
              where token_position.idx between v_window_start and v_window_end
                and v_tokens[token_position.idx] = lower(v_term)
            ) then
              v_matches := false;
              exit;
            end if;
          end loop;
          if v_matches then exit; end if;
        end loop;
        if v_matches then exit; end if;
      end loop;
      if v_matches then return next v_livro_id; end if;
    end loop;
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

  if v_type = 'prox' then
    v_left_ast := p_ast -> 'left';
    v_right_ast := p_ast -> 'right';
    if jsonb_typeof(v_left_ast) is distinct from 'object' or jsonb_typeof(v_right_ast) is distinct from 'object'
      or v_left_ast ->> 'type' is distinct from 'term' or v_right_ast ->> 'type' is distinct from 'term'
      or v_left_ast ->> 'field' is distinct from v_right_ast ->> 'field'
      or coalesce(v_left_ast ->> 'relation', '=') = 'exact'
      or coalesce(v_right_ast ->> 'relation', '=') = 'exact' then
      raise exception 'prox requer dois termos simples do mesmo índice.' using errcode = '22023';
    end if;
    v_field := v_left_ast ->> 'field';
    if v_field is null or v_field not in ('anywhere', 'title', 'author', 'publisher', 'subject', 'isbn', 'language', 'series', 'edition', 'publication_year', 'classification', 'publication_place', 'resource_type') then
      raise exception 'Campo prox inválido.' using errcode = '22023';
    end if;
    v_left_value := lower(btrim(v_left_ast ->> 'value'));
    v_right_value := lower(btrim(v_right_ast ->> 'value'));
    if v_left_value is null or v_right_value is null
      or v_left_value !~ '^[[:alnum:]]+$' or v_right_value !~ '^[[:alnum:]]+$' then
      raise exception 'prox aceita um token por termo.' using errcode = '22023';
    end if;
    if jsonb_typeof(p_ast -> 'distance') is distinct from 'object'
      or coalesce(p_ast -> 'distance' ->> 'comparison', '') not in ('<', '<=', '=', '>=', '>', '<>')
      or coalesce(p_ast -> 'distance' ->> 'value', '') !~ '^\d{1,2}$' then
      raise exception 'Distância prox inválida.' using errcode = '22023';
    end if;
    v_distance_comparison := p_ast -> 'distance' ->> 'comparison';
    v_distance := (p_ast -> 'distance' ->> 'value')::integer;
    if v_distance > 20 or jsonb_typeof(p_ast -> 'ordered') is distinct from 'boolean' then
      raise exception 'Distância ou ordenação prox inválida.' using errcode = '22023';
    end if;
    v_ordered := (p_ast ->> 'ordered')::boolean;
    select coalesce(array_agg(ids.livro_id), array[]::uuid[])
      into v_left from public.library_public_catalog_cql_ids(v_left_ast, p_depth + 1) ids(livro_id);
    select coalesce(array_agg(ids.livro_id), array[]::uuid[])
      into v_right from public.library_public_catalog_cql_ids(v_right_ast, p_depth + 1) ids(livro_id);

    for v_livro_id in
      select livro.id from public.catalogo_livros livro
      where livro.ativo is true and livro.opac_visivel is true
        and livro.id = any(v_left) and livro.id = any(v_right)
    loop
      v_matches := false;
      for v_text in select public.library_public_catalog_cql_field_values(v_livro_id, v_field)
      loop
        v_tokens := regexp_split_to_array(lower(v_text), '[^[:alnum:]]+');
        for v_left_position in 1..coalesce(array_length(v_tokens, 1), 0)
        loop
          if v_tokens[v_left_position] <> v_left_value then continue; end if;
          for v_right_position in 1..coalesce(array_length(v_tokens, 1), 0)
          loop
            if v_tokens[v_right_position] <> v_right_value then continue; end if;
            if v_ordered and v_right_position <= v_left_position then continue; end if;
            v_delta := case when v_ordered then v_right_position - v_left_position
              else abs(v_right_position - v_left_position) end;
            if (v_distance_comparison = '<' and v_delta < v_distance)
              or (v_distance_comparison = '<=' and v_delta <= v_distance)
              or (v_distance_comparison = '=' and v_delta = v_distance)
              or (v_distance_comparison = '>=' and v_delta >= v_distance)
              or (v_distance_comparison = '>' and v_delta > v_distance)
              or (v_distance_comparison = '<>' and v_delta <> v_distance) then
              v_matches := true;
              exit;
            end if;
          end loop;
          if v_matches then exit; end if;
        end loop;
        if v_matches then exit; end if;
      end loop;
      if v_matches then return next v_livro_id; end if;
    end loop;
    return;
  end if;

  raise exception 'Operador CQL inválido.' using errcode = '22023';
end;
$$;

revoke all on function public.library_public_catalog_cql_field_values(uuid, text) from public, anon, authenticated;
grant execute on function public.library_public_catalog_cql_field_values(uuid, text) to service_role;
revoke all on function public.library_public_catalog_cql_ids(jsonb, integer) from public, anon, authenticated;
grant execute on function public.library_public_catalog_cql_ids(jsonb, integer) to service_role;

commit;
