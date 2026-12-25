begin;

create index if not exists biblioteca_visitas_operador_registro_idx
  on public.biblioteca_visitas (registrado_por, registrado_em desc)
  where registrado_por is not null;

create or replace function public.biblioteca_registrar_visitas(
  p_data date,
  p_tipo text,
  p_quantidade integer,
  p_motivo_ajuste text default null,
  p_chave_idempotencia uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_operador uuid := auth.uid();
  v_total bigint;
  v_id uuid;
  v_motivo text := nullif(btrim(p_motivo_ajuste), '');
  v_existing public.biblioteca_visitas%rowtype;
  v_recent_entries integer;
begin
  if v_operador is null or not public.has_system_permission('pode_biblioteca_operar') then
    raise insufficient_privilege using message = 'Permissão de operação da Biblioteca necessária.';
  end if;
  if p_chave_idempotencia is null then
    raise check_violation using message = 'A chave de idempotência da contagem é obrigatória.';
  end if;
  if p_data is null or p_data > current_date or p_data < current_date - 365 then
    raise check_violation using message = 'A data deve estar entre hoje e os últimos 365 dias.';
  end if;
  if p_tipo is null or p_tipo not in ('associado', 'visitante') then
    raise check_violation using message = 'Tipo de visita inválido.';
  end if;
  if p_quantidade is null or p_quantidade = 0 or p_quantidade < -500 or p_quantidade > 500 then
    raise check_violation using message = 'A quantidade deve ser diferente de zero e não pode exceder 500.';
  end if;
  if p_quantidade < 0 and (v_motivo is null or length(v_motivo) < 8 or length(v_motivo) > 200) then
    raise check_violation using message = 'Ajustes negativos precisam de justificativa entre 8 e 200 caracteres.';
  end if;
  if p_quantidade > 0 then
    v_motivo := null;
  end if;

  perform pg_advisory_xact_lock(hashtextextended('biblioteca-visita:' || p_chave_idempotencia::text, 0));
  select visita.* into v_existing
  from public.biblioteca_visitas visita
  where visita.chave_idempotencia = p_chave_idempotencia
  for update;
  if found then
    if v_existing.registrado_por is distinct from v_operador
      or v_existing.data_visita is distinct from p_data
      or v_existing.tipo is distinct from p_tipo
      or v_existing.quantidade is distinct from p_quantidade::smallint
      or v_existing.motivo_ajuste is distinct from v_motivo then
      raise unique_violation using message = 'A chave de idempotência já foi usada com outra contagem.';
    end if;
    return v_existing.id;
  end if;

  perform pg_advisory_xact_lock(hashtextextended('biblioteca-visitas-operador:' || v_operador::text, 0));
  select count(*)::integer into v_recent_entries
  from public.biblioteca_visitas visita
  where visita.registrado_por = v_operador
    and visita.registrado_em > now() - interval '1 hour';
  if v_recent_entries >= 60 then
    raise check_violation using message = 'O operador excedeu 60 lançamentos de visitas em uma hora.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_data::text || ':' || p_tipo, 0));
  select coalesce(sum(visita.quantidade), 0)
  into v_total
  from public.biblioteca_visitas visita
  where visita.data_visita = p_data and visita.tipo = p_tipo;
  if v_total + p_quantidade < 0 then
    raise check_violation using message = 'O ajuste excede a quantidade registrada para esse dia e tipo.';
  end if;

  insert into public.biblioteca_visitas (data_visita, tipo, quantidade, motivo_ajuste, registrado_por, chave_idempotencia)
  values (p_data, p_tipo, p_quantidade, v_motivo, v_operador, p_chave_idempotencia)
  returning id into v_id;
  return v_id;
end;
$$;

revoke all on function public.biblioteca_registrar_visitas(date, text, integer, text, uuid) from public, anon;
grant execute on function public.biblioteca_registrar_visitas(date, text, integer, text, uuid) to authenticated;

comment on function public.biblioteca_registrar_visitas(date, text, integer, text, uuid) is
  'Registra contagem idempotente de visitas, com limite de 60 eventos por operador em uma janela móvel de uma hora.';

commit;
