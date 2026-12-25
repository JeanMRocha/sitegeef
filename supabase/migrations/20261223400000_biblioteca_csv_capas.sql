begin;

-- Preserve the bibliographic import contract while adding safe cover URL round-tripping.
create or replace function public.library_import_catalog_csv(p_items jsonb)
returns jsonb language plpgsql security definer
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
  v_edition text;
  v_publication_year integer;
  v_physical_description text;
  v_publication_place text;
  v_classification text;
  v_call_number text;
  v_cover_url text;
  v_created integer := 0;
  v_skipped integer := 0;
begin
  if not public.can_access_library_module('biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 500 then
    raise check_violation using message = 'A importação deve conter de 1 a 500 obras.';
  end if;
  for v_item in select value from jsonb_array_elements(p_items) loop
    v_title := nullif(trim(v_item->>'titulo'), '');
    v_author := nullif(trim(v_item->>'autor'), '');
    v_isbn := nullif(trim(v_item->>'isbn'), '');
    v_edition := nullif(trim(v_item->>'edicao'), '');
    v_physical_description := nullif(trim(v_item->>'descricao_fisica'), '');
    v_publication_place := nullif(trim(v_item->>'local_publicacao'), '');
    v_classification := nullif(trim(v_item->>'classificacao'), '');
    v_call_number := nullif(trim(v_item->>'numero_chamada'), '');
    v_cover_url := nullif(trim(v_item->>'capa_url'), '');
    if v_title is null then raise check_violation using message = 'Toda obra precisa de título.'; end if;
    if v_edition is not null and char_length(v_edition) > 80 then
      raise check_violation using message = 'Edição deve ter até 80 caracteres.';
    end if;
    if v_physical_description is not null and char_length(v_physical_description) > 240 then
      raise check_violation using message = 'Descrição física deve ter até 240 caracteres.';
    end if;
    if v_publication_place is not null and char_length(v_publication_place) > 160 then
      raise check_violation using message = 'Local de publicação deve ter até 160 caracteres.';
    end if;
    if v_classification is not null and char_length(v_classification) > 80 then raise check_violation using message = 'Classificação deve ter até 80 caracteres.'; end if;
    if v_call_number is not null and char_length(v_call_number) > 120 then raise check_violation using message = 'Número de chamada deve ter até 120 caracteres.'; end if;
    if v_cover_url is not null and char_length(v_cover_url) > 2048 then raise check_violation using message = 'URL da capa deve ter até 2048 caracteres.'; end if;
    if v_cover_url is not null and not (
      (v_cover_url ~ '^/brand/[[:alnum:]_.-]+(/[[:alnum:]_.-]+)*$' and v_cover_url !~ '(^|/)\.\.(/|$)')
      or lower(v_cover_url) ~ '^https://(books\.google\.com|books\.googleusercontent\.com|covers\.openlibrary\.org)/[[:graph:]]+$'
      or lower(v_cover_url) ~ '^https://nycgpokqlmrfzegjlrwa\.supabase\.co/storage/v1/object/public/[[:graph:]]+$'
    ) then
      raise check_violation using message = 'URL da capa não pertence a uma fonte pública permitida.';
    end if;
    if nullif(trim(v_item->>'ano_publicacao'), '') is not null then
      if jsonb_typeof(v_item->'ano_publicacao') <> 'number' or (v_item->>'ano_publicacao') !~ '^\d{4}$' then
        raise check_violation using message = 'Ano de publicação deve ser um número inteiro de quatro dígitos.';
      end if;
      v_publication_year := (v_item->>'ano_publicacao')::integer;
      if v_publication_year not between 1000 and 2200 then
        raise check_violation using message = 'Ano de publicação fora do intervalo permitido.';
      end if;
    else
      v_publication_year := null;
    end if;

    select id into v_book_id from public.catalogo_livros
      where chave_catalogo = public.book_catalog_key(v_title, v_author, v_isbn) for update;
    if v_book_id is not null then
      if exists (select 1 from public.obras where livro_id = v_book_id) then
        v_skipped := v_skipped + 1;
      else
        insert into public.obras (livro_id, titulo, autor, editora, isbn, categoria, sinopse, capa_url, publico, ativo)
        select id, titulo, autor, editora, isbn, categoria, sinopse, capa_url, publico, true
          from public.catalogo_livros where id = v_book_id returning id into v_work_id;
        update public.catalogo_livros set
          edicao = coalesce(edicao, v_edition),
          ano_publicacao = coalesce(ano_publicacao, v_publication_year),
          descricao_fisica = coalesce(descricao_fisica, v_physical_description),
          local_publicacao = coalesce(local_publicacao, v_publication_place),
          classificacao = coalesce(classificacao, v_classification),
          numero_chamada = coalesce(numero_chamada, v_call_number),
          capa_url = coalesce(capa_url, v_cover_url)
        where id = v_book_id;
        perform public.library_import_custom_fields_for_work(v_work_id, v_item->'campos_personalizados');
        v_created := v_created + 1;
      end if;
      continue;
    end if;

    insert into public.catalogo_livros (
      titulo, autor, editora, isbn, categoria, sinopse, capa_url, publico, tipo_material, colecao, idioma, serie,
      edicao, ano_publicacao, descricao_fisica, local_publicacao, classificacao, numero_chamada
    ) values (
      v_title, v_author, nullif(trim(v_item->>'editora'), ''), v_isbn,
      nullif(trim(v_item->>'categoria'), ''), nullif(trim(v_item->>'sinopse'), ''), v_cover_url, nullif(trim(v_item->>'publico'), ''),
      nullif(trim(v_item->>'tipo_material'), ''), nullif(trim(v_item->>'colecao'), ''), nullif(trim(v_item->>'idioma'), ''), nullif(trim(v_item->>'serie'), ''),
      v_edition, v_publication_year, v_physical_description, v_publication_place, v_classification, v_call_number
    ) on conflict (chave_catalogo) do nothing returning id into v_book_id;
    if v_book_id is null then
      v_skipped := v_skipped + 1;
      continue;
    end if;
    insert into public.obras (livro_id, titulo, autor, editora, isbn, categoria, sinopse, capa_url, publico, ativo)
    values (v_book_id, v_title, v_author, nullif(trim(v_item->>'editora'), ''), v_isbn,
      nullif(trim(v_item->>'categoria'), ''), nullif(trim(v_item->>'sinopse'), ''), v_cover_url, nullif(trim(v_item->>'publico'), ''), true)
    returning id into v_work_id;

    v_primary_author := null;
    if jsonb_typeof(v_item->'autores') = 'array' then
      for v_author_item in select value from jsonb_array_elements(v_item->'autores') loop
        v_author := nullif(trim(v_author_item->>'nome'), '');
        v_role := coalesce(nullif(trim(v_author_item->>'papel'), ''), 'autor');
        if v_author is null or length(v_author) > 200 or v_role not in ('autor', 'organizador', 'tradutor', 'ilustrador', 'editor') then
          raise check_violation using message = 'Autor ou papel inválido no arquivo CSV.';
        end if;
        insert into public.catalogo_autores (nome) values (v_author) on conflict (nome_normalizado) do nothing;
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
          where tipo = v_identifier_type and valor_normalizado = lower(regexp_replace(btrim(v_identifier_value), '[^[:alnum:]]', '', 'g'));
        if v_existing_identifier_book is not null and v_existing_identifier_book <> v_book_id then
          raise check_violation using message = 'Identificador alternativo já pertence a outra obra.';
        end if;
        insert into public.catalogo_identificadores (livro_id, tipo, valor)
        values (v_book_id, v_identifier_type, v_identifier_value) on conflict (tipo, valor_normalizado) do nothing;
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
