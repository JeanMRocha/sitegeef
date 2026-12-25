begin;

create or replace function public.library_import_catalog_marc(p_items jsonb)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_item jsonb;
  v_subject_item jsonb;
  v_subject text;
  v_subject_key text;
  v_key text;
  v_title text;
  v_author text;
  v_isbn text;
  v_seen_keys text[] := array[]::text[];
  v_seen_subjects text[];
  v_subjects jsonb;
  v_item_result jsonb;
  v_created integer := 0;
  v_skipped integer := 0;
  v_book_id uuid;
  v_work_id uuid;
  v_primary_subject_id uuid;
  v_subject_id uuid;
  v_subject_active boolean;
  v_linked_subject_count integer;
  v_subjects_linked integer := 0;
  v_subject_index integer;
begin
  if auth.uid() is null or not public.has_system_permission('pode_biblioteca_operar') then
    raise insufficient_privilege using message = 'Permissão de operação da Biblioteca necessária.';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 500 then
    raise check_violation using message = 'A importação MARC deve conter de 1 a 500 obras.';
  end if;

  for v_item in select value from jsonb_array_elements(p_items) loop
    if jsonb_typeof(v_item) <> 'object' then
      raise check_violation using message = 'Cada registro MARC precisa ser um objeto bibliográfico.';
    end if;
    v_title := nullif(btrim(v_item->>'titulo'), '');
    v_author := nullif(btrim(v_item->>'autor'), '');
    v_isbn := nullif(btrim(v_item->>'isbn'), '');
    if v_title is null then raise check_violation using message = 'Toda obra MARC precisa de título.'; end if;
    v_key := public.book_catalog_key(v_title, v_author, v_isbn);
    if v_key = any(v_seen_keys) then
      raise check_violation using message = 'O arquivo MARC contém obras repetidas.';
    end if;
    v_seen_keys := array_append(v_seen_keys, v_key);

    v_subjects := coalesce(v_item->'assuntos', '[]'::jsonb);
    if jsonb_typeof(v_subjects) <> 'array' or jsonb_array_length(v_subjects) > 50 then
      raise check_violation using message = 'Cada registro MARC aceita até 50 assuntos.';
    end if;
    v_seen_subjects := array[]::text[];
    for v_subject_item in
      select subject.value
      from jsonb_array_elements(v_subjects) with ordinality as subject(value, ordinal)
      order by subject.ordinal
    loop
      if jsonb_typeof(v_subject_item) <> 'string' then
        raise check_violation using message = 'Assuntos MARC precisam ser textos.';
      end if;
      v_subject := nullif(btrim(v_subject_item #>> '{}'), '');
      if v_subject is null or char_length(v_subject) not between 2 and 160 then
        raise check_violation using message = 'Assuntos MARC precisam ter entre 2 e 160 caracteres.';
      end if;
      v_subject_key := lower(v_subject);
      if v_subject_key = any(v_seen_subjects) then
        raise check_violation using message = 'O registro MARC contém assuntos repetidos.';
      end if;
      v_seen_subjects := array_append(v_seen_subjects, v_subject_key);
    end loop;

  end loop;

  for v_item in select value from jsonb_array_elements(p_items) loop
    v_item_result := public.library_import_catalog_csv(jsonb_build_array(v_item));
    v_created := v_created + coalesce((v_item_result->>'created')::integer, 0);
    v_skipped := v_skipped + coalesce((v_item_result->>'skipped_existing')::integer, 0);
    if coalesce((v_item_result->>'created')::integer, 0) = 0 then continue; end if;

    v_subjects := coalesce(v_item->'assuntos', '[]'::jsonb);
    if jsonb_array_length(v_subjects) = 0 then continue; end if;

    v_title := btrim(v_item->>'titulo');
    v_author := nullif(btrim(v_item->>'autor'), '');
    v_isbn := nullif(btrim(v_item->>'isbn'), '');
    v_key := public.book_catalog_key(v_title, v_author, v_isbn);
    select livro.id, livro.assunto_principal_id into v_book_id, v_primary_subject_id
    from public.catalogo_livros livro where livro.chave_catalogo = v_key for update;
    select obra.id into v_work_id from public.obras obra where obra.livro_id = v_book_id;
    if v_book_id is null or v_work_id is null then
      raise check_violation using message = 'A obra MARC não foi criada no catálogo.';
    end if;

    select count(*) into v_linked_subject_count from public.catalogo_livro_assuntos where livro_id = v_book_id;
    v_subject_index := 0;
    for v_subject_item in
      select subject.value
      from jsonb_array_elements(v_subjects) with ordinality as subject(value, ordinal)
      order by subject.ordinal
    loop
      v_subject_index := v_subject_index + 1;
      v_subject := btrim(v_subject_item #>> '{}');
      insert into public.catalogo_assuntos (nome) values (v_subject)
        on conflict (nome_normalizado) do nothing;
      select assunto.id, assunto.ativo into v_subject_id, v_subject_active
      from public.catalogo_assuntos assunto where assunto.nome_normalizado = lower(v_subject);
      if v_subject_id is null or not v_subject_active then
        raise check_violation using message = 'O arquivo MARC usa um assunto inativo; ative a autoridade antes de importar.';
      end if;

      if v_subject_index = 1 then
        v_primary_subject_id := v_subject_id;
        update public.catalogo_livros set categoria = v_subject, assunto_principal_id = v_subject_id where id = v_book_id;
        update public.obras set categoria = v_subject where id = v_work_id;
        select count(*) into v_linked_subject_count from public.catalogo_livro_assuntos where livro_id = v_book_id;
      end if;
      if not exists (
        select 1 from public.catalogo_livro_assuntos
        where livro_id = v_book_id and assunto_id = v_subject_id
      ) then
        if v_linked_subject_count >= 50 then
          raise check_violation using message = 'A obra já possui 50 assuntos vinculados.';
        end if;
        v_linked_subject_count := v_linked_subject_count + 1;
      end if;
      insert into public.catalogo_livro_assuntos (livro_id, assunto_id, principal)
      values (v_book_id, v_subject_id, v_subject_id = v_primary_subject_id)
      on conflict (livro_id, assunto_id) do update set
        principal = public.catalogo_livro_assuntos.principal or excluded.principal;
      v_subjects_linked := v_subjects_linked + 1;
    end loop;
  end loop;

  return jsonb_build_object('created', v_created, 'skipped_existing', v_skipped, 'subjects_linked', v_subjects_linked);
end;
$$;

revoke all on function public.library_import_catalog_marc(jsonb) from public, anon;
grant execute on function public.library_import_catalog_marc(jsonb) to authenticated;

commit;
