begin;

create table public.biblioteca_periodicidades_seriados (
  codigo text primary key check (codigo ~ '^[a-z][a-z0-9_]{1,39}$'),
  nome text not null check (char_length(btrim(nome)) between 2 and 80),
  unidade text not null check (unidade in ('dia', 'semana', 'mes', 'ano')),
  quantidade smallint not null check (quantidade between 1 and 365),
  ativo boolean not null default true,
  sistema boolean not null default false,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

insert into public.biblioteca_periodicidades_seriados (codigo, nome, unidade, quantidade, sistema)
values
  ('semanal', 'Semanal', 'semana', 1, true),
  ('quinzenal', 'Quinzenal', 'semana', 2, true),
  ('mensal', 'Mensal', 'mes', 1, true),
  ('bimestral', 'Bimestral', 'mes', 2, true),
  ('trimestral', 'Trimestral', 'mes', 3, true),
  ('semestral', 'Semestral', 'mes', 6, true),
  ('anual', 'Anual', 'ano', 1, true)
on conflict (codigo) do nothing;

alter table public.biblioteca_assinaturas_seriados
  drop constraint if exists biblioteca_assinaturas_seriados_periodicidade_check;
alter table public.biblioteca_assinaturas_seriados
  add constraint biblioteca_assinaturas_seriados_periodicidade_fk
  foreign key (periodicidade) references public.biblioteca_periodicidades_seriados (codigo)
  on update cascade not valid;

create index biblioteca_periodicidades_seriados_ativas_idx
  on public.biblioteca_periodicidades_seriados (nome) where ativo;
alter table public.biblioteca_periodicidades_seriados enable row level security;
revoke all on public.biblioteca_periodicidades_seriados from anon, authenticated;
grant select, insert, update on public.biblioteca_periodicidades_seriados to authenticated;
create policy biblioteca_periodicidades_seriados_staff_read
  on public.biblioteca_periodicidades_seriados for select to authenticated
  using (public.can_access_library_module('biblioteca'));
create policy biblioteca_periodicidades_seriados_staff_write
  on public.biblioteca_periodicidades_seriados for all to authenticated
  using (public.can_access_library_module('biblioteca'))
  with check (public.can_access_library_module('biblioteca'));

create or replace function public.biblioteca_seriado_proxima_data(p_data date, p_periodicidade text, p_intervalo smallint)
returns date language plpgsql stable security definer strict
set search_path = pg_catalog, public
as $$
declare
  v_unidade text;
  v_quantidade integer;
  v_meses integer;
  v_inicio_mes date;
  v_fim_mes date;
  v_fim_mes_origem date;
begin
  select unidade, quantidade into v_unidade, v_quantidade
  from public.biblioteca_periodicidades_seriados where codigo = p_periodicidade;
  if not found or p_intervalo not between 1 and 24 then
    raise exception 'Periodicidade ou intervalo inválido' using errcode = '22023';
  end if;
  v_quantidade := v_quantidade * p_intervalo;
  if v_unidade = 'dia' then return p_data + v_quantidade; end if;
  if v_unidade = 'semana' then return p_data + (7 * v_quantidade); end if;
  v_meses := v_quantidade * case v_unidade when 'ano' then 12 else 1 end;
  v_inicio_mes := date_trunc('month', p_data::timestamp)::date + make_interval(months => v_meses);
  v_fim_mes := (date_trunc('month', v_inicio_mes::timestamp) + interval '1 month - 1 day')::date;
  v_fim_mes_origem := (date_trunc('month', p_data::timestamp) + interval '1 month - 1 day')::date;
  if p_data = v_fim_mes_origem then return v_fim_mes; end if;
  return v_inicio_mes + least(extract(day from p_data)::integer, extract(day from v_fim_mes)::integer) - 1;
end;
$$;
revoke all on function public.biblioteca_seriado_proxima_data(date, text, smallint) from public, anon, authenticated;

create or replace function public.biblioteca_seriado_criar_assinatura(
  p_livro_id uuid, p_inicio_em date, p_periodicidade text, p_fornecedor text default null,
  p_intervalo smallint default 1, p_fim_em date default null, p_observacao text default null
)
returns uuid language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare v_id uuid;
begin
  if auth.uid() is null or not public.has_system_permission('pode_biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  if p_inicio_em is null or (p_fim_em is not null and p_fim_em < p_inicio_em)
    or p_intervalo not between 1 and 24
    or not exists (select 1 from public.biblioteca_periodicidades_seriados where codigo = p_periodicidade and ativo) then
    raise exception 'Dados da assinatura inválidos' using errcode = '22023';
  end if;
  if not exists (select 1 from public.catalogo_livros where id = p_livro_id and ativo) then
    raise exception 'Título seriado indisponível' using errcode = '22023';
  end if;
  insert into public.biblioteca_assinaturas_seriados
    (livro_id, fornecedor, inicio_em, fim_em, periodicidade, intervalo, proximo_fasciculo_em, observacao, criado_por)
  values (p_livro_id, nullif(btrim(p_fornecedor), ''), p_inicio_em, p_fim_em, p_periodicidade, p_intervalo, p_inicio_em, nullif(btrim(p_observacao), ''), auth.uid())
  returning id into v_id;
  perform public.biblioteca_seriado_gerar_previsoes(v_id, least(coalesce(p_fim_em, current_date + 365), current_date + 365));
  return v_id;
end;
$$;
revoke all on function public.biblioteca_seriado_criar_assinatura(uuid, date, text, text, smallint, date, text) from public, anon;
grant execute on function public.biblioteca_seriado_criar_assinatura(uuid, date, text, text, smallint, date, text) to authenticated;

create or replace function public.biblioteca_seriado_atualizar_assinatura(
  p_assinatura_id uuid, p_fornecedor text, p_fim_em date, p_periodicidade text,
  p_intervalo smallint, p_motivo text
)
returns boolean language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare v_assinatura public.biblioteca_assinaturas_seriados%rowtype; v_motivo text := btrim(coalesce(p_motivo, ''));
begin
  if auth.uid() is null or not public.has_system_permission('pode_biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  if length(v_motivo) not between 3 and 500 or p_intervalo not between 1 and 24
    or not exists (select 1 from public.biblioteca_periodicidades_seriados where codigo = p_periodicidade and ativo) then
    raise exception 'Dados da assinatura inválidos' using errcode = '22023';
  end if;
  select * into v_assinatura from public.biblioteca_assinaturas_seriados where id = p_assinatura_id for update;
  if not found or not v_assinatura.ativo then raise exception 'Assinatura não encontrada ou encerrada' using errcode = '22023'; end if;
  if p_fim_em is not null and p_fim_em < v_assinatura.inicio_em then raise exception 'Fim da assinatura anterior ao início' using errcode = '22023'; end if;
  update public.biblioteca_assinaturas_seriados set fornecedor = nullif(btrim(p_fornecedor), ''), fim_em = p_fim_em,
    periodicidade = p_periodicidade, intervalo = p_intervalo, atualizado_em = now() where id = p_assinatura_id;
  insert into public.biblioteca_seriado_eventos (assinatura_id, acao, motivo, realizado_por)
  values (p_assinatura_id, 'assinatura_atualizada', v_motivo, auth.uid());
  return true;
end;
$$;
revoke all on function public.biblioteca_seriado_atualizar_assinatura(uuid, text, date, text, smallint, text) from public, anon;
grant execute on function public.biblioteca_seriado_atualizar_assinatura(uuid, text, date, text, smallint, text) to authenticated;

commit;
