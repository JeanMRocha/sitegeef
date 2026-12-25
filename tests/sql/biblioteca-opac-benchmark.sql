\set ON_ERROR_STOP on
begin;

insert into public.catalogo_livros (titulo, autor, editora, categoria)
select
  case when g = 20000 then 'Livro QA OPAC PERF SENTINEL 8F20' else 'Livro QA de escala ' || g end,
  case when g = 20000 then 'GEEF_OPAC_PERF_SENTINEL_8F20' else 'Autor QA ' || g end,
  'Editora QA ' || (g % 250),
  'Categoria QA ' || (g % 40)
from generate_series(1, 20000) as g;

analyze public.catalogo_livros;

do $$
declare
  sample_started_at timestamptz;
  samples_ms numeric[] := '{}';
  samples_adj_ms numeric[] := '{}';
  samples_window_ms numeric[] := '{}';
  match_count bigint;
  median_ms numeric;
  p95_ms numeric;
  median_adj_ms numeric;
  p95_adj_ms numeric;
  median_window_ms numeric;
  p95_window_ms numeric;
begin
  perform count(*)
  from public.biblioteca_buscar_catalogo_avancada(p_busca => 'GEEF_OPAC_PERF_SENTINEL_8F20');

  for sample_index in 1..25 loop
    sample_started_at := clock_timestamp();
    select count(*) into match_count
    from public.biblioteca_buscar_catalogo_avancada(p_busca => 'GEEF_OPAC_PERF_SENTINEL_8F20');
    if match_count <> 1 then
      raise exception 'A busca de escala esperava 1 resultado; recebeu %.', match_count;
    end if;
    samples_ms := array_append(
      samples_ms,
      extract(epoch from (clock_timestamp() - sample_started_at)) * 1000
    );
  end loop;

  select
    percentile_cont(0.5) within group (order by sample_ms),
    percentile_cont(0.95) within group (order by sample_ms)
  into median_ms, p95_ms
  from unnest(samples_ms) as timings(sample_ms);

  raise notice
    'Busca OPAC em 20000 obras sintéticas: 25 consultas; mediana_ms=%; p95_ms=%; 1 resultado por consulta.',
    round(median_ms, 2), round(p95_ms, 2);

  for sample_index in 1..25 loop
    sample_started_at := clock_timestamp();
    select count(*) into match_count
    from public.library_public_catalog_cql_ids(
      '{"type":"adjacent","field":"title","values":["OPAC","PERF"]}'::jsonb
    );
    if match_count <> 1 then
      raise exception 'CQL adj esperava 1 resultado; recebeu %.', match_count;
    end if;
    samples_adj_ms := array_append(
      samples_adj_ms,
      extract(epoch from (clock_timestamp() - sample_started_at)) * 1000
    );
  end loop;

  select
    percentile_cont(0.5) within group (order by sample_ms),
    percentile_cont(0.95) within group (order by sample_ms)
  into median_adj_ms, p95_adj_ms
  from unnest(samples_adj_ms) as timings(sample_ms);

  raise notice
    'CQL adj em 20000 obras sintéticas: 25 consultas; mediana_ms=%; p95_ms=%; 1 resultado por consulta.',
    round(median_adj_ms, 2), round(p95_adj_ms, 2);

  for sample_index in 1..25 loop
    sample_started_at := clock_timestamp();
    select count(*) into match_count
    from public.library_public_catalog_cql_ids(
      '{"type":"allWindow","field":"title","values":["OPAC","SENTINEL"],"windowSize":3}'::jsonb
    );
    if match_count <> 1 then
      raise exception 'CQL all/windowSize esperava 1 resultado; recebeu %.', match_count;
    end if;
    samples_window_ms := array_append(
      samples_window_ms,
      extract(epoch from (clock_timestamp() - sample_started_at)) * 1000
    );
  end loop;

  select
    percentile_cont(0.5) within group (order by sample_ms),
    percentile_cont(0.95) within group (order by sample_ms)
  into median_window_ms, p95_window_ms
  from unnest(samples_window_ms) as timings(sample_ms);

  raise notice
    'CQL all/windowSize em 20000 obras sintéticas: 25 consultas; mediana_ms=%; p95_ms=%; 1 resultado por consulta.',
    round(median_window_ms, 2), round(p95_window_ms, 2);
end;
$$;

rollback;
\echo 'Benchmark de busca e CQL concluído; todos os registros sintéticos foram revertidos.'
