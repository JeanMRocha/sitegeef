begin;

create table public.biblioteca_seriado_eventos (
  id uuid primary key default gen_random_uuid(),
  assinatura_id uuid not null references public.biblioteca_assinaturas_seriados(id) on delete restrict,
  fasciculo_id uuid references public.biblioteca_fasciculos_seriados(id) on delete restrict,
  acao text not null check (acao in ('assinatura_encerrada','fasciculo_cancelado')),
  motivo text not null check (length(btrim(motivo)) between 3 and 500),
  realizado_por uuid not null references auth.users(id) on delete restrict,
  realizado_em timestamptz not null default now(),
  check ((acao = 'fasciculo_cancelado') = (fasciculo_id is not null))
);
create index biblioteca_seriado_eventos_assinatura_idx on public.biblioteca_seriado_eventos (assinatura_id, realizado_em desc);
create index biblioteca_seriado_eventos_fasciculo_idx on public.biblioteca_seriado_eventos (fasciculo_id) where fasciculo_id is not null;

alter table public.biblioteca_seriado_eventos enable row level security;
revoke all on public.biblioteca_seriado_eventos from anon, authenticated;
grant select on public.biblioteca_seriado_eventos to authenticated;
create policy biblioteca_seriado_eventos_staff_select on public.biblioteca_seriado_eventos
  for select to authenticated using (public.has_system_permission('pode_biblioteca'));

create or replace function public.biblioteca_seriado_gerar_previsoes(p_assinatura_id uuid, p_ate date default null)
returns integer language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare v_assinatura public.biblioteca_assinaturas_seriados%rowtype; v_data date; v_ate date; v_count integer := 0;
begin
  if auth.uid() is null or not public.has_system_permission('pode_biblioteca') then raise exception 'Acesso negado' using errcode = '42501'; end if;
  select * into v_assinatura from public.biblioteca_assinaturas_seriados where id = p_assinatura_id for update;
  if not found or not v_assinatura.ativo then raise exception 'Assinatura não encontrada ou encerrada' using errcode = '22023'; end if;
  v_data := v_assinatura.proximo_fasciculo_em;
  v_ate := least(coalesce(p_ate, current_date + 365), coalesce(v_assinatura.fim_em, current_date + 365));
  if v_ate < v_data then return 0; end if;
  while v_data <= v_ate and v_count < 120 loop
    insert into public.biblioteca_fasciculos_seriados (assinatura_id, previsto_para)
    values (p_assinatura_id, v_data) on conflict (assinatura_id, previsto_para) do nothing;
    if found then v_count := v_count + 1; end if;
    v_data := public.biblioteca_seriado_proxima_data(v_data, v_assinatura.periodicidade, v_assinatura.intervalo);
  end loop;
  update public.biblioteca_assinaturas_seriados set proximo_fasciculo_em = v_data, atualizado_em = now() where id = p_assinatura_id;
  return v_count;
end;
$$;

create or replace function public.biblioteca_seriado_encerrar_assinatura(p_assinatura_id uuid, p_motivo text)
returns boolean language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare v_assinatura public.biblioteca_assinaturas_seriados%rowtype; v_motivo text := btrim(coalesce(p_motivo, ''));
begin
  if auth.uid() is null or not public.has_system_permission('pode_biblioteca') then raise exception 'Acesso negado' using errcode = '42501'; end if;
  if length(v_motivo) not between 3 and 500 then raise exception 'Informe um motivo entre 3 e 500 caracteres' using errcode = '22023'; end if;
  select * into v_assinatura from public.biblioteca_assinaturas_seriados where id = p_assinatura_id for update;
  if not found or not v_assinatura.ativo then raise exception 'Assinatura não encontrada ou já encerrada' using errcode = '22023'; end if;
  update public.biblioteca_assinaturas_seriados set ativo = false, atualizado_em = now() where id = p_assinatura_id;
  insert into public.biblioteca_seriado_eventos (assinatura_id, acao, motivo, realizado_por)
  values (p_assinatura_id, 'assinatura_encerrada', v_motivo, auth.uid());
  return true;
end;
$$;

create or replace function public.biblioteca_seriado_cancelar_fasciculo(p_fasciculo_id uuid, p_motivo text)
returns boolean language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare v_fasciculo public.biblioteca_fasciculos_seriados%rowtype; v_motivo text := btrim(coalesce(p_motivo, ''));
begin
  if auth.uid() is null or not public.has_system_permission('pode_biblioteca') then raise exception 'Acesso negado' using errcode = '42501'; end if;
  if length(v_motivo) not between 3 and 500 then raise exception 'Informe um motivo entre 3 e 500 caracteres' using errcode = '22023'; end if;
  select * into v_fasciculo from public.biblioteca_fasciculos_seriados where id = p_fasciculo_id for update;
  if not found or v_fasciculo.situacao <> 'previsto' then raise exception 'Somente fascículos previstos podem ser cancelados' using errcode = '22023'; end if;
  update public.biblioteca_fasciculos_seriados set situacao = 'cancelado', observacao = v_motivo where id = p_fasciculo_id;
  insert into public.biblioteca_seriado_eventos (assinatura_id, fasciculo_id, acao, motivo, realizado_por)
  values (v_fasciculo.assinatura_id, p_fasciculo_id, 'fasciculo_cancelado', v_motivo, auth.uid());
  return true;
end;
$$;

revoke all on function public.biblioteca_seriado_encerrar_assinatura(uuid, text) from public, anon;
revoke all on function public.biblioteca_seriado_cancelar_fasciculo(uuid, text) from public, anon;
grant execute on function public.biblioteca_seriado_encerrar_assinatura(uuid, text) to authenticated;
grant execute on function public.biblioteca_seriado_cancelar_fasciculo(uuid, text) to authenticated;

commit;
