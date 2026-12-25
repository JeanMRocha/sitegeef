begin;

create or replace function public.library_import_catalog_csv(p_items jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_item jsonb;
  v_title text;
  v_author text;
  v_isbn text;
  v_book_id uuid;
  v_created integer := 0;
  v_skipped integer := 0;
begin
  if not public.can_access_library_module('biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) < 1 or jsonb_array_length(p_items) > 500 then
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
          from public.catalogo_livros where id = v_book_id;
        v_created := v_created + 1;
      end if;
      continue;
    end if;
    insert into public.catalogo_livros (titulo, autor, editora, isbn, categoria, sinopse, publico)
    values (v_title, v_author, nullif(trim(v_item->>'editora'), ''), v_isbn,
      nullif(trim(v_item->>'categoria'), ''), nullif(trim(v_item->>'sinopse'), ''), nullif(trim(v_item->>'publico'), ''))
    on conflict (chave_catalogo) do nothing
    returning id into v_book_id;
    if v_book_id is null then
      v_skipped := v_skipped + 1;
      continue;
    end if;
    insert into public.obras (livro_id, titulo, autor, editora, isbn, categoria, sinopse, publico, ativo)
    values (v_book_id, v_title, v_author, nullif(trim(v_item->>'editora'), ''), v_isbn,
      nullif(trim(v_item->>'categoria'), ''), nullif(trim(v_item->>'sinopse'), ''), nullif(trim(v_item->>'publico'), ''), true);
    v_created := v_created + 1;
  end loop;
  return jsonb_build_object('created', v_created, 'skipped_existing', v_skipped);
end;
$$;

revoke all on function public.library_import_catalog_csv(jsonb) from public, anon;
grant execute on function public.library_import_catalog_csv(jsonb) to authenticated;

commit;
