begin;

create function public.library_import_custom_fields_for_work(p_obra_id uuid, p_fields jsonb)
returns boolean language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare v_values jsonb; v_count integer; v_matched integer;
begin
  if not public.can_access_library_module('biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  if p_fields is null or p_fields = 'null'::jsonb then return true; end if;
  if jsonb_typeof(p_fields) <> 'object' then
    raise check_violation using message = 'Campos personalizados do CSV precisam ser um objeto JSON.';
  end if;
  select count(*) into v_count from jsonb_object_keys(p_fields);
  if v_count > 50 then raise check_violation using message = 'O CSV excede 50 campos personalizados por obra.'; end if;
  select count(*) into v_matched
    from jsonb_each_text(p_fields) input
    join public.catalogo_campos_personalizados field
      on lower(btrim(field.nome)) = lower(btrim(input.key)) and field.ativo;
  if v_count <> v_matched then
    raise check_violation using message = 'O CSV contém campos personalizados não cadastrados ou inativos.';
  end if;
  select jsonb_object_agg(field.id::text, input.value) into v_values
    from jsonb_each_text(p_fields) input
    join public.catalogo_campos_personalizados field
      on lower(btrim(field.nome)) = lower(btrim(input.key)) and field.ativo;
  perform public.library_set_work_custom_fields(p_obra_id, coalesce(v_values, '{}'::jsonb));
  return true;
end;
$$;
revoke all on function public.library_import_custom_fields_for_work(uuid, jsonb) from public, anon;
grant execute on function public.library_import_custom_fields_for_work(uuid, jsonb) to authenticated;

create or replace function public.library_import_catalog_csv(p_items jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_item jsonb;
  v_author_item jsonb;
  v_identifier jsonb;
  v_title text;
  v_author text;
  v_primary_author text;
  v_isbn text;
  v_book_id uuid;
  v_author_id uuid;
  v_existing_identifier_book uuid;
  v_role text;
  v_identifier_type text;
  v_identifier_value text;
  v_work_id uuid;
  v_created integer := 0;
  v_skipped integer := 0;
begin
  if not public.can_access_library_module('biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise check_violation using message = 'A importação deve conter de 1 a 500 obras.';
  end if;
  if jsonb_array_length(p_items) < 1 or jsonb_array_length(p_items) > 500 then
    raise check_violation using message = 'A importação deve conter de 1 a 500 obras.';
  end if;
  for v_item in select value from jsonb_array_elements(p_items) loop
    v_title := nullif(trim(v_item->>'titulo'), '');
    v_author := nullif(trim(v_item->>'autor'), '');
    v_isbn := nullif(trim(v_item->>'isbn'), '');
    if v_title is null then raise check_violation using message = 'Toda obra precisa de título.'; end if;
    select id into v_book_id from public.catalogo_livros
      where chave_catalogo = public.book_catalog_key(v_title, v_author, v_isbn) for update;
    if v_book_id is not null then
      if exists (select 1 from public.obras where livro_id = v_book_id) then
        v_skipped := v_skipped + 1;
      else
        insert into public.obras (livro_id, titulo, autor, editora, isbn, categoria, sinopse, capa_url, publico, ativo)
        select id, titulo, autor, editora, isbn, categoria, sinopse, capa_url, publico, true
          from public.catalogo_livros where id = v_book_id returning id into v_work_id;
        perform public.library_import_custom_fields_for_work(v_work_id, v_item->'campos_personalizados');
        v_created := v_created + 1;
      end if;
      continue;
    end if;

    insert into public.catalogo_livros (titulo, autor, editora, isbn, categoria, sinopse, publico, tipo_material, colecao, idioma, serie)
    values (v_title, v_author, nullif(trim(v_item->>'editora'), ''), v_isbn,
      nullif(trim(v_item->>'categoria'), ''), nullif(trim(v_item->>'sinopse'), ''), nullif(trim(v_item->>'publico'), ''),
      nullif(trim(v_item->>'tipo_material'), ''), nullif(trim(v_item->>'colecao'), ''), nullif(trim(v_item->>'idioma'), ''), nullif(trim(v_item->>'serie'), ''))
    on conflict (chave_catalogo) do nothing
    returning id into v_book_id;
    if v_book_id is null then
      v_skipped := v_skipped + 1;
      continue;
    end if;
    insert into public.obras (livro_id, titulo, autor, editora, isbn, categoria, sinopse, publico, ativo)
    values (v_book_id, v_title, v_author, nullif(trim(v_item->>'editora'), ''), v_isbn,
      nullif(trim(v_item->>'categoria'), ''), nullif(trim(v_item->>'sinopse'), ''), nullif(trim(v_item->>'publico'), ''), true)
    returning id into v_work_id;

    v_primary_author := null;
    if jsonb_typeof(v_item->'autores') = 'array' then
      for v_author_item in select value from jsonb_array_elements(v_item->'autores') loop
        v_author := nullif(trim(v_author_item->>'nome'), '');
        v_role := coalesce(nullif(trim(v_author_item->>'papel'), ''), 'autor');
        if v_author is null or length(v_author) > 200 or v_role not in ('autor', 'organizador', 'tradutor', 'ilustrador', 'editor') then
          raise check_violation using message = 'Autor ou papel inválido no arquivo CSV.';
        end if;
        insert into public.catalogo_autores (nome) values (v_author)
          on conflict (nome_normalizado) do nothing;
        select id into v_author_id from public.catalogo_autores where nome_normalizado = lower(btrim(v_author));
        insert into public.catalogo_livro_autores (livro_id, autor_id, ordem, papel)
        values (v_book_id, v_author_id, greatest(1, coalesce((v_author_item->>'ordem')::integer, 1))::smallint, v_role)
        on conflict (livro_id, autor_id, papel) do update set ordem = excluded.ordem;
        if v_role = 'autor' and v_primary_author is null then v_primary_author := v_author; end if;
      end loop;
    elsif v_author is not null then
      v_primary_author := v_author;
    end if;
    if v_primary_author is distinct from v_author then
      update public.catalogo_livros set autor = v_primary_author where id = v_book_id;
      update public.obras set autor = v_primary_author where livro_id = v_book_id;
    end if;

    if jsonb_typeof(v_item->'identificadores') = 'array' then
      for v_identifier in select value from jsonb_array_elements(v_item->'identificadores') loop
        v_identifier_type := nullif(trim(v_identifier->>'tipo'), '');
        v_identifier_value := nullif(trim(v_identifier->>'valor'), '');
        if v_identifier_type is null or v_identifier_type not in ('isbn', 'issn', 'doi', 'oclc', 'codigo_barras', 'outro') or v_identifier_value is null or length(v_identifier_value) > 200 then
          raise check_violation using message = 'Identificador bibliográfico alternativo inválido.';
        end if;
        select livro_id into v_existing_identifier_book from public.catalogo_identificadores
          where tipo = v_identifier_type
            and valor_normalizado = lower(regexp_replace(btrim(v_identifier_value), '[^[:alnum:]]', '', 'g'));
        if v_existing_identifier_book is not null and v_existing_identifier_book <> v_book_id then
          raise check_violation using message = 'Identificador alternativo já pertence a outra obra.';
        end if;
        insert into public.catalogo_identificadores (livro_id, tipo, valor)
        values (v_book_id, v_identifier_type, v_identifier_value)
        on conflict (tipo, valor_normalizado) do nothing;
      end loop;
    end if;
    perform public.library_import_custom_fields_for_work(v_work_id, v_item->'campos_personalizados');
    v_created := v_created + 1;
  end loop;
  return jsonb_build_object('created', v_created, 'skipped_existing', v_skipped);
end;
$$;

revoke all on function public.library_import_catalog_csv(jsonb) from public, anon;
grant execute on function public.library_import_catalog_csv(jsonb) to authenticated;

commit;
