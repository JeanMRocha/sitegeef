\set ON_ERROR_STOP on
begin;
select replace(gen_random_uuid()::text, '-', '') as qa_run_id \gset

with catalog as (
  insert into public.catalogo_livros (titulo, autor, categoria, ativo, opac_visivel, atualizado_em)
  values
    ('QA OAI ' || :'qa_run_id' || ' A', 'Autoria QA', 'QA OAI', true, true, '2100-01-01T10:00:00Z'),
    ('QA OAI ' || :'qa_run_id' || ' B', 'Autoria QA', 'QA OAI', true, true, '2100-01-02T10:00:00Z'),
    ('QA OAI ' || :'qa_run_id' || ' oculta', 'Autoria QA', 'QA OAI', true, false, '2100-01-01T10:00:00Z')
  returning id, titulo
)
insert into public.obras (livro_id, titulo, autor, ativo)
select id, titulo, 'Autoria QA', true from catalog;

select id::text as qa_oai_second_id from public.obras where titulo = 'QA OAI ' || :'qa_run_id' || ' B' \gset
select id::text as qa_oai_hidden_id from public.obras where titulo = 'QA OAI ' || :'qa_run_id' || ' oculta' \gset
select set_config('qa.oai_second', :'qa_oai_second_id', true);
select set_config('qa.oai_hidden', :'qa_oai_hidden_id', true);

do $$
declare v_rows integer; v_total bigint; v_expected bigint; v_offset bigint; v_id uuid;
begin
  select count(*)::integer, max(total_count) into v_rows, v_total
  from public.library_oai_pmh_page(p_from => current_date, p_until => current_date, p_offset => 0, p_limit => 1);
  select count(*) into v_expected
  from public.obras obra join public.catalogo_livros livro on livro.id = obra.livro_id
  where obra.ativo and livro.ativo
    and (livro.atualizado_em at time zone 'UTC')::date = current_date;
  if v_rows <> least(v_expected, 1)::integer or v_total <> v_expected or v_total < 3 then
    raise exception 'A primeira página OAI retornou % linhas e total %.', v_rows, v_total;
  end if;
  select count(*) into v_offset
  from public.obras obra join public.catalogo_livros livro on livro.id = obra.livro_id
  where obra.ativo and livro.ativo
    and (livro.atualizado_em at time zone 'UTC')::date = current_date
    and obra.id < current_setting('qa.oai_hidden')::uuid;
  select obra_id into v_id
  from public.library_oai_pmh_page(p_from => current_date, p_until => current_date, p_offset => v_offset::integer, p_limit => 1);
  if v_id is distinct from current_setting('qa.oai_hidden')::uuid then
    raise exception 'A coleta OAI não preservou a obra ativa oculta do OPAC.';
  end if;
  if has_function_privilege('anon', 'public.library_oai_pmh_page(date,date,integer,integer)', 'EXECUTE')
    or has_function_privilege('authenticated', 'public.library_oai_pmh_page(date,date,integer,integer)', 'EXECUTE') then
    raise exception 'A paginação OAI foi exposta a perfis que não são service_role.';
  end if;
end;
$$;

rollback;
\echo 'OAI-PMH: paginação por ID, total, datas inclusivas, catálogo ativo completo e grants validados.'
