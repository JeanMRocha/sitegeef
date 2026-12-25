begin;

create table if not exists public.biblioteca_visitas (
  id uuid primary key default gen_random_uuid(),
  data_visita date not null,
  tipo text not null check (tipo in ('associado', 'visitante')),
  quantidade smallint not null check (quantidade between -500 and 500 and quantidade <> 0),
  motivo_ajuste text,
  registrado_por uuid references auth.users(id) on delete set null,
  registrado_em timestamptz not null default now(),
  check (
    (quantidade > 0 and motivo_ajuste is null)
    or (quantidade < 0 and motivo_ajuste is not null and length(btrim(motivo_ajuste)) between 8 and 200)
  )
);

create index if not exists biblioteca_visitas_data_tipo_idx
  on public.biblioteca_visitas (data_visita desc, tipo);

alter table public.biblioteca_visitas enable row level security;
revoke all on public.biblioteca_visitas from public, anon, authenticated;
grant select, insert, update, delete on public.biblioteca_visitas to service_role;

create or replace function public.biblioteca_registrar_visitas(
  p_data date,
  p_tipo text,
  p_quantidade integer,
  p_motivo_ajuste text default null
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
begin
  if v_operador is null or not public.has_system_permission('pode_biblioteca_operar') then
    raise insufficient_privilege using message = 'Permissão de operação da Biblioteca necessária.';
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

  perform pg_advisory_xact_lock(hashtextextended(p_data::text || ':' || p_tipo, 0));
  select coalesce(sum(visita.quantidade), 0)
  into v_total
  from public.biblioteca_visitas visita
  where visita.data_visita = p_data and visita.tipo = p_tipo;
  if v_total + p_quantidade < 0 then
    raise check_violation using message = 'O ajuste excede a quantidade registrada para esse dia e tipo.';
  end if;

  insert into public.biblioteca_visitas (data_visita, tipo, quantidade, motivo_ajuste, registrado_por)
  values (p_data, p_tipo, p_quantidade, case when p_quantidade < 0 then v_motivo end, v_operador)
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.biblioteca_resumo_visitas(p_de date, p_ate date)
returns table(data_visita date, associados bigint, visitantes bigint, total bigint)
language plpgsql
stable
security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if auth.uid() is null or not public.has_system_permission('pode_biblioteca_consultar') then
    raise insufficient_privilege using message = 'Permissão de consulta da Biblioteca necessária.';
  end if;
  if p_de is null or p_ate is null or p_de > p_ate or p_ate > current_date or p_ate - p_de > 365 then
    raise check_violation using message = 'Informe um período válido de até 366 dias, encerrado até hoje.';
  end if;

  return query
  with dias as (
    select serie.dia::date as dia
    from generate_series(p_de::timestamp, p_ate::timestamp, interval '1 day') as serie(dia)
  ), totais as (
    select visita.data_visita,
      sum(visita.quantidade) filter (where visita.tipo = 'associado')::bigint as associados,
      sum(visita.quantidade) filter (where visita.tipo = 'visitante')::bigint as visitantes
    from public.biblioteca_visitas visita
    where visita.data_visita between p_de and p_ate
    group by visita.data_visita
  )
  select dias.dia, coalesce(totais.associados, 0), coalesce(totais.visitantes, 0),
    coalesce(totais.associados, 0) + coalesce(totais.visitantes, 0)
  from dias left join totais on totais.data_visita = dias.dia
  order by dias.dia desc;
end;
$$;

revoke all on function public.biblioteca_registrar_visitas(date, text, integer, text) from public, anon;
revoke all on function public.biblioteca_resumo_visitas(date, date) from public, anon;
grant execute on function public.biblioteca_registrar_visitas(date, text, integer, text) to authenticated;
grant execute on function public.biblioteca_resumo_visitas(date, date) to authenticated;

comment on table public.biblioteca_visitas is
  'Contagem agregada e auditável de visitas à Biblioteca, sem identificação de visitantes.';
comment on column public.biblioteca_visitas.quantidade is
  'Incremento positivo ou correção negativa; ajustes negativos exigem justificativa.';

commit;
