\set ON_ERROR_STOP on
begin;

with livros as (
  insert into public.catalogo_livros (titulo, autor, editora, categoria, ativo, opac_visivel)
  values
    ('GEEFQA CQL E2E 4917Z Obra Um', 'GEEFQA CQL E2E 4917Z Autora', 'GEEFQA CQL E2E 4917Z Editora', 'GEEFQA CQL E2E 4917Z Categoria', true, true),
    ('GEEFQA CQL E2E 4917Z Obra Dois', 'GEEFQA CQL E2E 4917Z Excluir', 'GEEFQA CQL E2E 4917Z Editora', 'GEEFQA CQL E2E 4917Z Categoria', true, true),
    ('GEEFQA CQL E2E 4917Z Obra Oculta', 'GEEFQA CQL E2E 4917Z Autora', 'GEEFQA CQL E2E 4917Z Editora', 'GEEFQA CQL E2E 4917Z Categoria', true, false)
  returning id, titulo, autor
)
insert into public.obras (livro_id, titulo, autor, ativo)
select id, titulo, autor, true from livros;

update public.catalogo_livros
set idioma = 'GEEFQA CQL E2E 4917Z Idioma Z', serie = 'GEEFQA CQL E2E 4917Z Série Z',
  edicao = '2a edicao QA', ano_publicacao = 1984, classificacao = '133.9 QA',
  local_publicacao = 'GEEFQA CQL E2E 4917Z Londres', tipo_material = 'GEEFQA tipo material'
where titulo = 'GEEFQA CQL E2E 4917Z Obra Um';
update public.catalogo_livros
set idioma = 'GEEFQA CQL E2E 4917Z Idioma A', serie = 'GEEFQA CQL E2E 4917Z Série A'
where titulo = 'GEEFQA CQL E2E 4917Z Obra Dois';

insert into public.catalogo_autores (nome)
values ('GEEFQA CQL E2E 4917Z Autor Alternativo')
on conflict (nome_normalizado) do nothing;
insert into public.catalogo_livro_autores (livro_id, autor_id, ordem, papel)
select livro.id, autor.id, 2, 'organizador'
from public.catalogo_livros livro
join public.catalogo_autores autor on autor.nome_normalizado = lower('GEEFQA CQL E2E 4917Z Autor Alternativo')
where livro.titulo = 'GEEFQA CQL E2E 4917Z Obra Dois'
on conflict do nothing;
insert into public.catalogo_identificadores (livro_id, tipo, valor)
select livro.id, 'issn', 'QA-ISSN-4917Z'
from public.catalogo_livros livro
where livro.titulo = 'GEEFQA CQL E2E 4917Z Obra Dois';

do $$
declare
  v_and integer;
  v_or integer;
  v_not integer;
  v_subject integer;
  v_exact integer;
  v_exact_subject integer;
  v_exact_alt_author integer;
  v_exact_issn_as_isbn integer;
  v_exact_prefix integer;
  v_editorial integer;
  v_editorial_exact integer;
  v_edition integer;
  v_origin_place integer;
  v_resource_type integer;
  v_hidden integer;
  v_unavailable integer;
  v_total bigint;
  v_unavailable_total bigint;
  v_sorted_first uuid;
  v_sorted_series_first uuid;
  v_sorted_language_first uuid;
  v_prox_ordered integer;
  v_prox_unordered integer;
  v_prox_reversed integer;
  v_prox_distance integer;
  v_all_window integer;
  v_all_window_too_small integer;
  v_adjacent integer;
  v_adjacent_reversed integer;
  v_invalid_denied boolean := false;
begin
  if has_function_privilege('anon', 'public.library_public_catalog_cql_page(jsonb,integer,integer,boolean)', 'EXECUTE') then
    raise exception 'A RPC CQL ficou acessível ao perfil anon.';
  end if;
  if has_function_privilege('authenticated', 'public.library_public_catalog_cql_page(jsonb,integer,integer,boolean)', 'EXECUTE') then
    raise exception 'A RPC CQL ficou acessível ao perfil authenticated.';
  end if;
  if has_function_privilege('anon', 'public.library_public_catalog_cql_page(jsonb,jsonb,integer,integer,boolean)', 'EXECUTE') then
    raise exception 'A RPC CQL com sortBy ficou acessível ao perfil anon.';
  end if;
  if has_function_privilege('anon', 'public.library_public_catalog_cql_field_values(uuid,text)', 'EXECUTE') then
    raise exception 'Os valores internos para prox ficaram acessíveis ao perfil anon.';
  end if;

  select count(*) into v_and from public.library_public_catalog_cql_ids(
    '{"type":"and","left":{"type":"term","field":"title","value":"GEEFQA CQL E2E 4917Z Obra Um"},"right":{"type":"term","field":"author","value":"GEEFQA CQL E2E 4917Z Autora"}}'::jsonb
  );
  select count(*) into v_or from public.library_public_catalog_cql_ids(
    '{"type":"or","left":{"type":"term","field":"title","value":"GEEFQA CQL E2E 4917Z Obra Um"},"right":{"type":"term","field":"title","value":"GEEFQA CQL E2E 4917Z Obra Dois"}}'::jsonb
  );
  select count(*) into v_not from public.library_public_catalog_cql_ids(
    '{"type":"and","left":{"type":"term","field":"anywhere","value":"GEEFQA CQL E2E 4917Z"},"right":{"type":"not","expression":{"type":"term","field":"author","value":"GEEFQA CQL E2E 4917Z Excluir"}}}'::jsonb
  );
  select count(*) into v_subject from public.library_public_catalog_cql_ids(
    '{"type":"term","field":"subject","value":"GEEFQA CQL E2E 4917Z Categoria"}'::jsonb
  );
  select count(*) into v_exact from public.library_public_catalog_cql_ids(
    '{"type":"term","field":"title","value":"geefqa cql e2e 4917z obra um","relation":"exact"}'::jsonb
  );
  select count(*) into v_exact_subject from public.library_public_catalog_cql_ids(
    '{"type":"term","field":"subject","value":"geefqa cql e2e 4917z categoria","relation":"exact"}'::jsonb
  );
  select count(*) into v_exact_alt_author from public.library_public_catalog_cql_ids(
    '{"type":"term","field":"author","value":"geefqa cql e2e 4917z autor alternativo","relation":"exact"}'::jsonb
  );
  select count(*) into v_exact_issn_as_isbn from public.library_public_catalog_cql_ids(
    '{"type":"term","field":"isbn","value":"QA-ISSN-4917Z","relation":"exact"}'::jsonb
  );
  select count(*) into v_exact_prefix from public.library_public_catalog_cql_ids(
    '{"type":"term","field":"title","value":"GEEFQA CQL E2E 4917Z Obra","relation":"exact"}'::jsonb
  );
  select count(*) into v_editorial from public.library_public_catalog_cql_ids(
    '{"type":"term","field":"publication_year","value":"1984"}'::jsonb
  );
  select count(*) into v_editorial_exact from public.library_public_catalog_cql_ids(
    '{"type":"term","field":"classification","value":"133.9 QA","relation":"exact"}'::jsonb
  );
  select count(*) into v_edition from public.library_public_catalog_cql_ids(
    '{"type":"term","field":"edition","value":"2a edicao"}'::jsonb
  );
  select count(*) into v_origin_place from public.library_public_catalog_cql_ids(
    '{"type":"term","field":"publication_place","value":"GEEFQA CQL E2E 4917Z Londres","relation":"exact"}'::jsonb
  );
  select count(*) into v_resource_type from public.library_public_catalog_cql_ids(
    '{"type":"term","field":"resource_type","value":"GEEFQA tipo"}'::jsonb
  );
  select count(*) into v_prox_ordered from public.library_public_catalog_cql_ids(
    '{"type":"prox","left":{"type":"term","field":"title","value":"GEEFQA"},"right":{"type":"term","field":"title","value":"CQL"},"distance":{"comparison":"<=","value":1},"ordered":true}'::jsonb
  );
  select count(*) into v_prox_unordered from public.library_public_catalog_cql_ids(
    '{"type":"prox","left":{"type":"term","field":"title","value":"CQL"},"right":{"type":"term","field":"title","value":"GEEFQA"},"distance":{"comparison":"<=","value":1},"ordered":false}'::jsonb
  );
  select count(*) into v_prox_reversed from public.library_public_catalog_cql_ids(
    '{"type":"prox","left":{"type":"term","field":"title","value":"CQL"},"right":{"type":"term","field":"title","value":"GEEFQA"},"distance":{"comparison":"<=","value":1},"ordered":true}'::jsonb
  );
  select count(*) into v_prox_distance from public.library_public_catalog_cql_ids(
    '{"type":"prox","left":{"type":"term","field":"title","value":"GEEFQA"},"right":{"type":"term","field":"title","value":"Obra"},"distance":{"comparison":">","value":3},"ordered":true}'::jsonb
  );
  select count(*) into v_all_window from public.library_public_catalog_cql_ids(
    '{"type":"allWindow","field":"title","values":["GEEFQA","Obra"],"windowSize":5}'::jsonb
  );
  select count(*) into v_all_window_too_small from public.library_public_catalog_cql_ids(
    '{"type":"allWindow","field":"title","values":["GEEFQA","Obra"],"windowSize":4}'::jsonb
  );
  select count(*) into v_adjacent from public.library_public_catalog_cql_ids(
    '{"type":"adjacent","field":"title","values":["GEEFQA","CQL"]}'::jsonb
  );
  select count(*) into v_adjacent_reversed from public.library_public_catalog_cql_ids(
    '{"type":"adjacent","field":"title","values":["CQL","GEEFQA"]}'::jsonb
  );
  select count(obra_id)::integer, max(total_count) into v_hidden, v_total
  from public.library_public_catalog_cql_page(
    '{"type":"term","field":"title","value":"GEEFQA CQL E2E 4917Z Obra Oculta"}'::jsonb, 1, 24, false
  );
  select count(obra_id)::integer, max(total_count) into v_unavailable, v_unavailable_total
  from public.library_public_catalog_cql_page(
    '{"type":"term","field":"title","value":"GEEFQA CQL E2E 4917Z Obra Um"}'::jsonb, 1, 24, true
  );
  select obra_id into v_sorted_first
  from public.library_public_catalog_cql_page(
    '{"type":"term","field":"anywhere","value":"GEEFQA CQL E2E 4917Z"}'::jsonb,
    '[{"field":"publisher","direction":"asc"},{"field":"author","direction":"asc"}]'::jsonb,
    1, 1, false
  ) where obra_id is not null;
  select obra_id into v_sorted_series_first
  from public.library_public_catalog_cql_page(
    '{"type":"term","field":"anywhere","value":"GEEFQA CQL E2E 4917Z"}'::jsonb,
    '[{"field":"series","direction":"asc"}]'::jsonb,
    1, 1, false
  ) where obra_id is not null;
  select obra_id into v_sorted_language_first
  from public.library_public_catalog_cql_page(
    '{"type":"term","field":"anywhere","value":"GEEFQA CQL E2E 4917Z"}'::jsonb,
    '[{"field":"language","direction":"desc"}]'::jsonb,
    1, 1, false
  ) where obra_id is not null;
  if v_and <> 1 or v_or <> 2 or v_not <> 1 or v_subject <> 2 or v_exact <> 1 or v_exact_subject <> 2 or v_exact_alt_author <> 1 or v_exact_issn_as_isbn <> 0 or v_exact_prefix <> 0 or v_editorial <> 1 or v_editorial_exact <> 1 or v_edition <> 1 or v_origin_place <> 1 or v_resource_type <> 1 or v_hidden <> 0 or v_total <> 0
    or v_unavailable <> 0 or v_unavailable_total <> 0 then
    raise exception 'Resultado inesperado CQL: AND %, OR %, NOT %, assunto %, exact título %, exact assunto %, exact autor %, ISSN como ISBN %, exact prefixo %, ano %, classificação %, edição %, local %, tipo %, oculta %/% e indisponível %/%.', v_and, v_or, v_not, v_subject, v_exact, v_exact_subject, v_exact_alt_author, v_exact_issn_as_isbn, v_exact_prefix, v_editorial, v_editorial_exact, v_edition, v_origin_place, v_resource_type, v_hidden, v_total, v_unavailable, v_unavailable_total;
  end if;
  if v_sorted_first is distinct from (select id from public.obras where titulo = 'GEEFQA CQL E2E 4917Z Obra Um') then
    raise exception 'A segunda chave sortBy não foi aplicada antes da paginação.';
  end if;
  if v_sorted_series_first is distinct from (select id from public.obras where titulo = 'GEEFQA CQL E2E 4917Z Obra Dois')
    or v_sorted_language_first is distinct from (select id from public.obras where titulo = 'GEEFQA CQL E2E 4917Z Obra Um') then
    raise exception 'sortBy por série ou idioma não aplicou índice/direção antes da paginação.';
  end if;
  if v_prox_ordered <> 2 or v_prox_unordered <> 2 or v_prox_reversed <> 0 or v_prox_distance <> 2 then
    raise exception 'Resultado prox inesperado: ordered %, unordered %, invertido %, distância %.', v_prox_ordered, v_prox_unordered, v_prox_reversed, v_prox_distance;
  end if;
  if v_all_window <> 2 or v_all_window_too_small <> 0 then
    raise exception 'Resultado all/windowSize inesperado: janela 5 %, janela 4 %.', v_all_window, v_all_window_too_small;
  end if;
  if v_adjacent <> 2 or v_adjacent_reversed <> 0 then
    raise exception 'Resultado adj inesperado: sequência %, ordem invertida %.', v_adjacent, v_adjacent_reversed;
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
  v_invalid_denied := false;
  begin
    perform * from public.library_public_catalog_cql_ids(
      '{"type":"term","field":"title","value":"x","relation":"prox"}'::jsonb
    );
  exception when invalid_parameter_value then v_invalid_denied := true;
  end;
  if not v_invalid_denied then raise exception 'Relação CQL não permitida foi aceita pelo banco.'; end if;
  v_invalid_denied := false;
  begin
    perform * from public.library_public_catalog_cql_page(
      '{"type":"term","field":"title","value":"x"}'::jsonb,
      '[{"field":"sql","direction":"asc"}]'::jsonb,
      1, 1, false
    );
  exception when invalid_parameter_value then v_invalid_denied := true;
  end;
  if not v_invalid_denied then raise exception 'Índice sortBy não permitido foi aceito pelo banco.'; end if;
  v_invalid_denied := false;
  begin
    perform * from public.library_public_catalog_cql_ids(
      '{"type":"prox","left":{"type":"term","field":"title","value":"a"},"right":{"type":"term","field":"title","value":"b"},"distance":{"comparison":"invalid","value":1},"ordered":false}'::jsonb
    );
  exception when invalid_parameter_value then v_invalid_denied := true;
  end;
  if not v_invalid_denied then raise exception 'Modificador prox inválido foi aceito pelo banco.'; end if;
  v_invalid_denied := false;
  begin
    perform * from public.library_public_catalog_cql_ids(
      '{"type":"allWindow","field":"title","values":["a","b"],"windowSize":21}'::jsonb
    );
  exception when invalid_parameter_value then v_invalid_denied := true;
  end;
  if not v_invalid_denied then raise exception 'windowSize acima do limite foi aceito pelo banco.'; end if;
end;
$$;

rollback;
\echo 'OPAC CQL: AND, OR, NOT, exact, all/windowSize, adj, prox, sortBy múltiplo, assunto, visibilidade e privilégios validados.'
