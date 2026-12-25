begin;

alter table public.biblioteca_relatorios_salvos
  drop constraint if exists biblioteca_relatorios_salvos_filtros_check;

alter table public.biblioteca_relatorios_salvos
  add constraint biblioteca_relatorios_salvos_filtros_check check (
    jsonb_typeof(filtros) = 'object'
    and filtros - array['from', 'to', 'locationId', 'subjectId', 'datasets']::text[] = '{}'::jsonb
    and (
      not (filtros ? 'datasets')
      or (
        jsonb_typeof(filtros->'datasets') = 'array'
        and jsonb_array_length(filtros->'datasets') between 1 and 4
        and (filtros->'datasets') <@ '["acervo", "gerais", "atrasados", "abertos"]'::jsonb
      )
    )
  );

commit;
