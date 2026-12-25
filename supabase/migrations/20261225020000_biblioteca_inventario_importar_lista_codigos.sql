begin;

create or replace function public.biblioteca_inventario_registrar_lista_codigos(
  p_inventario_id uuid,
  p_codigos text[]
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_raw text;
  v_codigo text;
  v_resultado text;
  v_vistos text[] := array[]::text[];
  v_localizados integer := 0;
  v_extras integer := 0;
  v_duplicados integer := 0;
begin
  if auth.uid() is null or not public.has_system_permission('pode_biblioteca') then
    raise exception 'Acesso negado' using errcode = '42501';
  end if;
  if p_codigos is null or cardinality(p_codigos) < 1 or cardinality(p_codigos) > 5000 then
    raise exception 'A lista deve conter de 1 a 5000 códigos' using errcode = '22023';
  end if;

  perform 1 from public.biblioteca_inventarios
  where id = p_inventario_id and estado = 'em_andamento'
  for update;
  if not found then
    raise exception 'Inventário inexistente ou encerrado' using errcode = '22023';
  end if;

  foreach v_raw in array p_codigos loop
    v_codigo := btrim(coalesce(v_raw, ''));
    if v_codigo = '' or length(v_codigo) > 120 then
      raise exception 'Código inválido na lista' using errcode = '22023';
    end if;
    if v_codigo = any(v_vistos) then
      v_duplicados := v_duplicados + 1;
      continue;
    end if;
    v_vistos := array_append(v_vistos, v_codigo);
    v_resultado := public.biblioteca_inventario_registrar_codigo(p_inventario_id, v_codigo);
    if v_resultado = 'extra' then
      v_extras := v_extras + 1;
    else
      v_localizados := v_localizados + 1;
    end if;
  end loop;

  return jsonb_build_object(
    'localizados', v_localizados,
    'extras', v_extras,
    'duplicados', v_duplicados
  );
end;
$$;

revoke all on function public.biblioteca_inventario_registrar_lista_codigos(uuid, text[]) from public, anon;
grant execute on function public.biblioteca_inventario_registrar_lista_codigos(uuid, text[]) to authenticated;

commit;
