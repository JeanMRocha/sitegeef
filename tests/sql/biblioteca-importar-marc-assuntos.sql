begin;

select set_config(
  'request.jwt.claim.sub',
  (select id::text from auth.users where email = 'fixture-biblioteca@geef.local'),
  true
);
select set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub', (select id::text from auth.users where email = 'fixture-biblioteca@geef.local'),
    'app_metadata', jsonb_build_object('perfil', 'bibliotecario')
  )::text,
  true
);
select set_config(
  'test.library_reader_id',
  (select id::text from auth.users where email = 'fixture-leitura@geef.local'),
  true
);
set local role authenticated;

do $$
declare
  v_title text := 'QA importação MARC assuntos múltiplos';
  v_author text := 'Equipe MARC QA';
  v_result jsonb;
  v_existing jsonb;
  v_work_id uuid;
  v_subject_count integer;
  v_primary_count integer;
  v_primary_subject text;
begin
  v_result := public.library_import_catalog_marc(jsonb_build_array(jsonb_build_object(
    'titulo', v_title,
    'autor', v_author,
    'autores', jsonb_build_array(jsonb_build_object('nome', v_author, 'papel', 'autor', 'ordem', 1)),
    'isbn', '9780000000991',
    'categoria', 'QA Assunto MARC principal',
    'assuntos', jsonb_build_array('QA Assunto MARC principal', 'QA Assunto MARC secundário')
  )));
  if (v_result->>'created')::integer <> 1 or (v_result->>'subjects_linked')::integer <> 2 then
    raise exception 'Importação MARC não informou a obra e os dois assuntos: %', v_result;
  end if;

  select obra.id into v_work_id
  from public.obras obra join public.catalogo_livros livro on livro.id = obra.livro_id
  where livro.isbn = '9780000000991' and obra.titulo = v_title;
  if v_work_id is null then raise exception 'A obra MARC de teste não foi criada.'; end if;

  select count(*), count(*) filter (where rel.principal), max(assunto.nome) filter (where rel.principal)
  into v_subject_count, v_primary_count, v_primary_subject
  from public.catalogo_livro_assuntos rel
  join public.catalogo_livros livro on livro.id = rel.livro_id
  join public.catalogo_assuntos assunto on assunto.id = rel.assunto_id
  where livro.isbn = '9780000000991';
  if v_subject_count <> 2 or v_primary_count <> 1 or v_primary_subject <> 'QA Assunto MARC principal' then
    raise exception 'Esperados dois assuntos e o primeiro como único principal; encontrados %, %, %.', v_subject_count, v_primary_count, v_primary_subject;
  end if;

  v_existing := public.library_import_catalog_marc(jsonb_build_array(jsonb_build_object(
    'titulo', v_title,
    'autor', v_author,
    'isbn', '9780000000991',
    'categoria', 'Assunto que não deve substituir o existente',
    'assuntos', jsonb_build_array('Assunto que não deve substituir o existente')
  )));
  if (v_existing->>'created')::integer <> 0 or (v_existing->>'skipped_existing')::integer <> 1
    or (v_existing->>'subjects_linked')::integer <> 0 then
    raise exception 'A segunda importação alterou um registro preexistente: %', v_existing;
  end if;
  select count(*) into v_subject_count
  from public.catalogo_livro_assuntos rel
  join public.catalogo_livros livro on livro.id = rel.livro_id
  where livro.isbn = '9780000000991';
  if v_subject_count <> 2 then raise exception 'A segunda importação modificou os assuntos existentes.'; end if;

  begin
    perform public.library_import_catalog_marc(jsonb_build_array(jsonb_build_object(
      'titulo', 'QA MARC com assuntos repetidos',
      'autor', v_author,
      'assuntos', jsonb_build_array('QA Assunto duplicado', 'qa assunto duplicado')
    )));
    raise exception 'A RPC aceitou assuntos duplicados no mesmo registro.';
  exception when check_violation then
    null;
  end;
  if exists (select 1 from public.obras where titulo = 'QA MARC com assuntos repetidos') then
    raise exception 'A validação de assuntos repetidos deixou uma obra parcialmente gravada.';
  end if;

  perform set_config(
    'request.jwt.claim.sub',
    current_setting('test.library_reader_id'),
    true
  );
  perform set_config(
    'request.jwt.claims',
    jsonb_build_object(
      'sub', current_setting('test.library_reader_id'),
      'app_metadata', jsonb_build_object('perfil', 'leitor')
    )::text,
    true
  );
  begin
    perform public.library_import_catalog_marc(jsonb_build_array(jsonb_build_object(
      'titulo', 'QA MARC sem permissão de operação',
      'autor', v_author,
      'assuntos', jsonb_build_array('QA Assunto não autorizado')
    )));
    raise exception 'A RPC permitiu gravação direta sem permissão de operação.';
  exception when insufficient_privilege then
    null;
  end;
  if exists (select 1 from public.obras where titulo = 'QA MARC sem permissão de operação') then
    raise exception 'A checagem RBAC deixou uma obra não autorizada parcialmente gravada.';
  end if;
end;
$$;

rollback;
