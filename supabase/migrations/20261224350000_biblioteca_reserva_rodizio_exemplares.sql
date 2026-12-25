begin;

create table if not exists public.biblioteca_reserva_rodizio (
  obra_id uuid primary key references public.obras(id) on delete cascade,
  ultimo_exemplar_id uuid references public.exemplares(id) on delete set null,
  atualizado_em timestamptz not null default now()
);

alter table public.biblioteca_reserva_rodizio enable row level security;
revoke all on table public.biblioteca_reserva_rodizio from public, anon, authenticated;

create or replace function public.library_confirm_reservation(p_reserva_id uuid, p_exemplar_id uuid default null)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_reserva public.reservas%rowtype;
  v_exemplar public.exemplares%rowtype;
  v_primeira_reserva_id uuid;
  v_ultimo_exemplar_id uuid;
  v_ultimo_codigo text;
begin
  if not public.can_access_library_module('biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;

  select * into v_reserva from public.reservas where id = p_reserva_id;
  if not found or v_reserva.status is distinct from 'aguardando' then
    raise check_violation using message = 'A reserva não está aguardando.';
  end if;

  -- Serializa todas as confirmações da obra antes de ler o cursor de rodízio.
  perform 1 from public.obras where id = v_reserva.obra_id and ativo is true for update;
  if not found then
    raise check_violation using message = 'A obra não existe ou está inativa.';
  end if;

  select id into v_primeira_reserva_id
  from public.reservas
  where obra_id = v_reserva.obra_id and status = 'aguardando' and exemplar_id is null
  order by posicao_fila nulls last, criado_em, id
  limit 1;
  if v_primeira_reserva_id is distinct from p_reserva_id then
    raise check_violation using message = 'A reserva deve respeitar a ordem da fila.';
  end if;

  select rodizio.ultimo_exemplar_id into v_ultimo_exemplar_id
  from public.biblioteca_reserva_rodizio rodizio
  where rodizio.obra_id = v_reserva.obra_id;
  if v_ultimo_exemplar_id is not null then
    select exemplar.codigo into v_ultimo_codigo
    from public.exemplares exemplar where exemplar.id = v_ultimo_exemplar_id;
  end if;

  select exemplar.* into v_exemplar
  from public.exemplares exemplar
  join public.biblioteca_situacoes_exemplares situacao on situacao.codigo = exemplar.situacao
  where exemplar.obra_id = v_reserva.obra_id
    and situacao.ativo and not situacao.impede_emprestimo and not situacao.controlado_circulacao
    and (v_ultimo_codigo is null or exemplar.codigo > v_ultimo_codigo)
  order by exemplar.codigo nulls last, exemplar.id
  limit 1
  for update of exemplar;

  if not found then
    select exemplar.* into v_exemplar
    from public.exemplares exemplar
    join public.biblioteca_situacoes_exemplares situacao on situacao.codigo = exemplar.situacao
    where exemplar.obra_id = v_reserva.obra_id
      and situacao.ativo and not situacao.impede_emprestimo and not situacao.controlado_circulacao
    order by exemplar.codigo nulls last, exemplar.id
    limit 1
    for update of exemplar;
  end if;

  if not found then
    raise check_violation using message = 'Não há exemplar disponível para esta reserva.';
  end if;
  if p_exemplar_id is not null and v_exemplar.id is distinct from p_exemplar_id then
    raise check_violation using message = 'O exemplar informado não é o próximo do rodízio.';
  end if;

  update public.reservas
  set status = 'confirmado', exemplar_id = v_exemplar.id
  where id = p_reserva_id and status = 'aguardando';
  if not found then
    raise check_violation using message = 'A reserva foi alterada durante a confirmação.';
  end if;
  update public.exemplares set situacao = 'reservado' where id = v_exemplar.id;
  insert into public.biblioteca_reserva_rodizio (obra_id, ultimo_exemplar_id, atualizado_em)
  values (v_reserva.obra_id, v_exemplar.id, now())
  on conflict (obra_id) do update
  set ultimo_exemplar_id = excluded.ultimo_exemplar_id, atualizado_em = excluded.atualizado_em;
  return true;
end;
$$;

revoke all on function public.library_confirm_reservation(uuid, uuid) from public, anon;
grant execute on function public.library_confirm_reservation(uuid, uuid) to authenticated;

commit;
