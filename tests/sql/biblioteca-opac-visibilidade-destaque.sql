\set ON_ERROR_STOP on
begin;

select id::text as biblioteca_user_id from auth.users where email = 'fixture-biblioteca@geef.local' \gset
select id::text as livraria_user_id from auth.users where email = 'fixture-livraria@geef.local' \gset
select replace(gen_random_uuid()::text, '-', '') as qa_run_id \gset

with livros as (
  insert into public.catalogo_livros (titulo, autor, categoria, ativo, opac_visivel, destaque_opac)
  values
    ('QA OPAC ' || :'qa_run_id' || ' visível destaque A', 'Autoria QA', 'QA destaque', true, true, true),
    ('QA OPAC ' || :'qa_run_id' || ' visível normal B', 'Autoria QA', 'QA destaque', true, true, false),
    ('QA OPAC ' || :'qa_run_id' || ' oculta C', 'Autoria QA', 'QA destaque', true, false, false)
  returning id, titulo
)
insert into public.obras (livro_id, titulo, autor, ativo)
select id, titulo, 'Autoria QA', true from livros;

select id::text as qa_featured_work_id from public.obras where titulo = 'QA OPAC ' || :'qa_run_id' || ' visível destaque A' \gset
select id::text as qa_visible_work_id from public.obras where titulo = 'QA OPAC ' || :'qa_run_id' || ' visível normal B' \gset
select id::text as qa_hidden_work_id from public.obras where titulo = 'QA OPAC ' || :'qa_run_id' || ' oculta C' \gset
select set_config('qa.opac_run_id', :'qa_run_id', true);

set local role authenticated;
select set_config('request.jwt.claim.sub', :'biblioteca_user_id', true);
select public.library_set_work_opac_settings(:'qa_visible_work_id'::uuid, false, true);
reset role;

do $$
begin
  if (select opac_visivel or destaque_opac from public.catalogo_livros where titulo = 'QA OPAC ' || current_setting('qa.opac_run_id') || ' visível normal B') then
    raise exception 'Ocultar a obra não desativou o destaque junto com a visibilidade.';
  end if;
  if not has_function_privilege('anon', 'public.biblioteca_buscar_catalogo_visivel_avancada(text,text,text,text,text,text,text,text)', 'EXECUTE') then
    raise exception 'A busca avançada visível não está acessível ao perfil público.';
  end if;
  if has_function_privilege('anon', 'public.library_set_work_opac_settings(uuid,boolean,boolean)', 'EXECUTE') then
    raise exception 'O perfil público recebeu permissão para alterar exibição do OPAC.';
  end if;
end;
$$;

set local role anon;
do $$
declare v_total bigint; v_count integer;
begin
  select count(*)::integer, max(total_count) into v_count, v_total
  from public.library_public_catalog_page(p_titulo => 'QA OPAC ' || current_setting('qa.opac_run_id'), p_pagina => 1, p_por_pagina => 24)
  where obra_id is not null;
  if v_count <> 1 or v_total <> 1 then
    raise exception 'O OPAC retornou % obras / total %; deveria retornar somente a obra visível e ativa.', v_count, v_total;
  end if;
  if exists (select 1 from public.biblioteca_buscar_catalogo_visivel_avancada(p_titulo => 'QA OPAC ' || current_setting('qa.opac_run_id') || ' oculta C')) then
    raise exception 'A busca avançada pública revelou a obra oculta.';
  end if;
end;
$$;
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', :'livraria_user_id', true);
do $$
declare v_denied boolean := false;
begin
  begin
    perform public.library_set_work_opac_settings('00000000-0000-0000-0000-000000000001'::uuid, false, false);
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'A Livraria alterou controles de publicação exclusivos da Biblioteca.'; end if;
end;
$$;
reset role;

rollback;
\echo 'OPAC: visibilidade, destaque da home, total/paginação e separação de permissões validados.'
