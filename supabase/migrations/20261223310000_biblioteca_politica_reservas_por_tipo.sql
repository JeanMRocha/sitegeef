begin;

alter table public.biblioteca_tipos_associacao
  add column permite_reservas boolean not null default true,
  add column limite_reservas_ativas integer not null default 0
    check (limite_reservas_ativas between 0 and 100);

create table public.biblioteca_politica_reserva_eventos (
  id uuid primary key default gen_random_uuid(),
  tipo_associacao_id uuid not null references public.biblioteca_tipos_associacao(id) on delete restrict,
  ator_id uuid references auth.users(id) on delete set null,
  antes jsonb not null,
  depois jsonb not null,
  ocorrido_em timestamptz not null default now()
);
create index biblioteca_politica_reserva_eventos_tipo_idx
  on public.biblioteca_politica_reserva_eventos (tipo_associacao_id, ocorrido_em desc);
alter table public.biblioteca_politica_reserva_eventos enable row level security;
revoke all on public.biblioteca_politica_reserva_eventos from anon, authenticated;
grant select on public.biblioteca_politica_reserva_eventos to authenticated;
create policy biblioteca_politica_reserva_eventos_staff
  on public.biblioteca_politica_reserva_eventos for select to authenticated
  using (public.can_access_library_module('biblioteca'));

create index reservas_pessoa_ativas_idx
  on public.reservas (pessoa_id, status)
  where status in ('aguardando', 'confirmado');

create or replace function public.biblioteca_listar_politicas_reserva_associacao()
returns table (
  tipo_associacao_id uuid,
  permite_reservas boolean,
  limite_reservas_ativas integer
)
language plpgsql stable security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if not public.can_access_library_module('biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  return query
    select tipo.id, tipo.permite_reservas, tipo.limite_reservas_ativas
    from public.biblioteca_tipos_associacao tipo
    order by tipo.nome;
end;
$$;

create or replace function public.biblioteca_definir_politica_reserva_associacao(
  p_tipo_associacao_id uuid,
  p_permite_reservas boolean,
  p_limite_reservas_ativas integer
)
returns boolean
language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_antes jsonb;
  v_depois jsonb;
begin
  if not public.can_access_library_module('biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  if p_tipo_associacao_id is null or p_permite_reservas is null
    or p_limite_reservas_ativas not between 0 and 100 then
    raise check_violation using message = 'Informe uma regra de reserva válida.';
  end if;
  select jsonb_build_object(
    'permite_reservas', tipo.permite_reservas,
    'limite_reservas_ativas', tipo.limite_reservas_ativas
  ) into v_antes
  from public.biblioteca_tipos_associacao tipo
  where tipo.id = p_tipo_associacao_id
  for update;
  if not found then raise no_data_found using message = 'Tipo de associação não encontrado.'; end if;

  update public.biblioteca_tipos_associacao
  set permite_reservas = p_permite_reservas,
      limite_reservas_ativas = p_limite_reservas_ativas,
      atualizado_em = now()
  where id = p_tipo_associacao_id;
  v_depois := jsonb_build_object(
    'permite_reservas', p_permite_reservas,
    'limite_reservas_ativas', p_limite_reservas_ativas
  );
  insert into public.biblioteca_politica_reserva_eventos
    (tipo_associacao_id, ator_id, antes, depois)
  values (p_tipo_associacao_id, auth.uid(), v_antes, v_depois);
  return true;
end;
$$;

create or replace function public.biblioteca_resolver_politica_reserva_pessoa(p_pessoa_id uuid)
returns table (permite_reservas boolean, limite_reservas_ativas integer, tipo_associacao_id uuid)
language plpgsql stable security definer
set search_path = pg_catalog, public
as $$
declare
  v_tipo uuid;
  v_permite boolean;
  v_limite integer;
begin
  select associacao.tipo_associacao_id into v_tipo
  from public.biblioteca_associacoes associacao
  where associacao.pessoa_id = p_pessoa_id
    and associacao.status = 'ativo'
    and associacao.inicio_em <= current_date
    and (associacao.fim_em is null or associacao.fim_em >= current_date)
  order by associacao.inicio_em desc, associacao.criado_em desc
  limit 1;
  if v_tipo is null then
    return query select true, 0, null::uuid;
    return;
  end if;
  select tipo.permite_reservas, tipo.limite_reservas_ativas
    into v_permite, v_limite
  from public.biblioteca_tipos_associacao tipo where tipo.id = v_tipo;
  return query select coalesce(v_permite, true), coalesce(v_limite, 0), v_tipo;
end;
$$;

create or replace function public.library_create_reservation(p_pessoa_id uuid, p_obra_id uuid)
returns public.reservas
language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_pessoa public.pessoas%rowtype;
  v_reserva public.reservas%rowtype;
  v_posicao integer;
  v_permite boolean;
  v_limite integer;
  v_ativas integer;
begin
  if not public.can_access_library_module('biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  select * into v_pessoa from public.pessoas where id = p_pessoa_id for update;
  if not found or v_pessoa.status is distinct from 'ativo' then
    raise check_violation using message = 'A pessoa não está ativa para reserva.';
  end if;
  perform 1 from public.obras where id = p_obra_id and ativo is true for update;
  if not found then raise check_violation using message = 'A obra não existe ou está inativa.'; end if;
  if exists (
    select 1 from public.reservas
    where obra_id = p_obra_id and pessoa_id = p_pessoa_id
      and status in ('aguardando', 'confirmado')
  ) then raise unique_violation using message = 'A pessoa já possui uma reserva ativa para esta obra.'; end if;

  select politica.permite_reservas, politica.limite_reservas_ativas
    into v_permite, v_limite
  from public.biblioteca_resolver_politica_reserva_pessoa(p_pessoa_id) politica;
  if not coalesce(v_permite, true) then
    raise check_violation using message = 'O tipo de associação não permite reservas.';
  end if;
  if coalesce(v_limite, 0) > 0 then
    select count(*) into v_ativas from public.reservas
    where pessoa_id = p_pessoa_id and status in ('aguardando', 'confirmado');
    if v_ativas >= v_limite then
      raise check_violation using message = 'A pessoa atingiu o limite de reservas ativas do tipo de associação.';
    end if;
  end if;

  select coalesce(max(posicao_fila), 0) + 1 into v_posicao
  from public.reservas where obra_id = p_obra_id and status = 'aguardando';
  insert into public.reservas (pessoa_id, obra_id, posicao_fila, status)
  values (p_pessoa_id, p_obra_id, v_posicao, 'aguardando') returning * into v_reserva;
  return v_reserva;
end;
$$;

create or replace function public.library_reader_create_reservation(p_obra_id uuid)
returns public.reservas
language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_pessoa_id uuid;
  v_pessoa public.pessoas%rowtype;
  v_reserva public.reservas%rowtype;
  v_posicao integer;
  v_permite boolean;
  v_limite integer;
  v_ativas integer;
begin
  select usuario.pessoa_id into v_pessoa_id
  from public.usuarios_sistema usuario where usuario.id = auth.uid();
  if v_pessoa_id is null then
    raise insufficient_privilege using message = 'Sua conta não está vinculada a uma pessoa GEEF.';
  end if;
  select * into v_pessoa from public.pessoas where id = v_pessoa_id for update;
  if not found or v_pessoa.status is distinct from 'ativo' then
    raise check_violation using message = 'O cadastro da pessoa está inativo.';
  end if;
  perform 1 from public.obras where id = p_obra_id and ativo is true for update;
  if not found then raise check_violation using message = 'A obra não existe ou está inativa.'; end if;
  if exists (
    select 1 from public.reservas
    where pessoa_id = v_pessoa_id and obra_id = p_obra_id
      and status in ('aguardando', 'confirmado')
  ) then raise unique_violation using message = 'Você já possui uma reserva ativa para esta obra.'; end if;

  select politica.permite_reservas, politica.limite_reservas_ativas
    into v_permite, v_limite
  from public.biblioteca_resolver_politica_reserva_pessoa(v_pessoa_id) politica;
  if not coalesce(v_permite, true) then
    raise check_violation using message = 'O tipo de associação não permite reservas.';
  end if;
  if coalesce(v_limite, 0) > 0 then
    select count(*) into v_ativas from public.reservas
    where pessoa_id = v_pessoa_id and status in ('aguardando', 'confirmado');
    if v_ativas >= v_limite then
      raise check_violation using message = 'Você atingiu o limite de reservas ativas do tipo de associação.';
    end if;
  end if;

  select coalesce(max(posicao_fila), 0) + 1 into v_posicao
  from public.reservas where obra_id = p_obra_id and status = 'aguardando';
  insert into public.reservas (pessoa_id, obra_id, posicao_fila, status)
  values (v_pessoa_id, p_obra_id, v_posicao, 'aguardando') returning * into v_reserva;
  return v_reserva;
end;
$$;

revoke all on function public.biblioteca_listar_politicas_reserva_associacao() from public, anon;
revoke all on function public.biblioteca_definir_politica_reserva_associacao(uuid, boolean, integer) from public, anon;
revoke all on function public.biblioteca_resolver_politica_reserva_pessoa(uuid) from public, anon, authenticated;
revoke all on function public.library_create_reservation(uuid, uuid) from public, anon;
revoke all on function public.library_reader_create_reservation(uuid) from public, anon;
grant execute on function public.biblioteca_listar_politicas_reserva_associacao() to authenticated;
grant execute on function public.biblioteca_definir_politica_reserva_associacao(uuid, boolean, integer) to authenticated;
grant execute on function public.library_create_reservation(uuid, uuid) to authenticated;
grant execute on function public.library_reader_create_reservation(uuid) to authenticated;

commit;
