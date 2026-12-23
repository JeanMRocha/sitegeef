\set ON_ERROR_STOP on
begin;

with livros as (
  insert into public.catalogo_livros (titulo, autor, editora, categoria, ativo, opac_visivel)
  values
    ('QA CQL E2E 4917Z Obra Um', 'QA CQL E2E 4917Z Autora', 'QA CQL E2E 4917Z Editora', 'QA CQL E2E 4917Z Categoria', true, true),
    ('QA CQL E2E 4917Z Obra Dois', 'QA CQL E2E 4917Z Excluir', 'QA CQL E2E 4917Z Editora', 'QA CQL E2E 4917Z Categoria', true, true),
    ('QA CQL E2E 4917Z Obra Oculta', 'QA CQL E2E 4917Z Autora', 'QA CQL E2E 4917Z Editora', 'QA CQL E2E 4917Z Categoria', true, false)
  returning id, titulo, autor
)
insert into public.obras (livro_id, titulo, autor, ativo)
select id, titulo, autor, true from livros;

do $$
declare
  v_and integer;
  v_or integer;
  v_not integer;
  v_subject integer;
  v_hidden integer;
  v_unavailable integer;
  v_total bigint;
  v_unavailable_total bigint;
  v_invalid_denied boolean := false;
begin
  if has_function_privilege('anon', 'public.library_public_catalog_cql_page(jsonb,integer,integer,boolean)', 'EXECUTE') then
    raise exception 'A RPC CQL ficou acessível ao perfil anon.';
  end if;
  if has_function_privilege('authenticated', 'public.library_public_catalog_cql_page(jsonb,integer,integer,boolean)', 'EXECUTE') then
    raise exception 'A RPC CQL ficou acessível ao perfil authenticated.';
  end if;

  select count(*) into v_and from public.library_public_catalog_cql_ids(
    '{"type":"and","left":{"type":"term","field":"title","value":"QA CQL E2E 4917Z Obra Um"},"right":{"type":"term","field":"author","value":"QA CQL E2E 4917Z Autora"}}'::jsonb
  );
  select count(*) into v_or from public.library_public_catalog_cql_ids(
    '{"type":"or","left":{"type":"term","field":"title","value":"QA CQL E2E 4917Z Obra Um"},"right":{"type":"term","field":"title","value":"QA CQL E2E 4917Z Obra Dois"}}'::jsonb
  );
  select count(*) into v_not from public.library_public_catalog_cql_ids(
    '{"type":"and","left":{"type":"term","field":"anywhere","value":"QA CQL E2E 4917Z"},"right":{"type":"not","expression":{"type":"term","field":"author","value":"QA CQL E2E 4917Z Excluir"}}}'::jsonb
  );
  select count(*) into v_subject from public.library_public_catalog_cql_ids(
    '{"type":"term","field":"subject","value":"QA CQL E2E 4917Z Categoria"}'::jsonb
  );
  select count(obra_id)::integer, max(total_count) into v_hidden, v_total
  from public.library_public_catalog_cql_page(
    '{"type":"term","field":"title","value":"QA CQL E2E 4917Z Obra Oculta"}'::jsonb, 1, 24, false
  );
  select count(obra_id)::integer, max(total_count) into v_unavailable, v_unavailable_total
  from public.library_public_catalog_cql_page(
    '{"type":"term","field":"title","value":"QA CQL E2E 4917Z Obra Um"}'::jsonb, 1, 24, true
  );
  if v_and <> 1 or v_or <> 2 or v_not <> 1 or v_subject <> 2 or v_hidden <> 0 or v_total <> 0
    or v_unavailable <> 0 or v_unavailable_total <> 0 then
    raise exception 'Resultado inesperado CQL: AND %, OR %, NOT %, assunto %, oculta %/% e indisponível %/%.', v_and, v_or, v_not, v_subject, v_hidden, v_total, v_unavailable, v_unavailable_total;
  end if;

  begin
    perform * from public.library_public_catalog_cql_ids('{"type":"term","field":"sql","value":"x"}'::jsonb);
  exception when invalid_parameter_value then v_invalid_denied := true;
  end;
  if not v_invalid_denied then raise exception 'Campo CQL não permitido foi aceito pelo banco.'; end if;
  v_invalid_denied := false;
  begin
    perform * from public.library_public_catalog_cql_ids('{"type":"term","value":"x"}'::jsonb);
  exception when invalid_parameter_value then v_invalid_denied := true;
  end;
  if not v_invalid_denied then raise exception 'Campo CQL ausente foi aceito pelo banco.'; end if;
end;
$$;

rollback;
\echo 'OPAC CQL: AND, OR, NOT, assunto, visibilidade e privilégios validados.'
