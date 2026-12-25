begin;

alter table public.reservas
  add column if not exists exemplar_id uuid references public.exemplares(id);

create index if not exists reservas_fila_aguardando_idx
  on public.reservas (obra_id, posicao_fila, criado_em)
  where status = 'aguardando';

create or replace function public.library_create_loan(
  p_exemplar_id uuid,
  p_pessoa_id uuid,
  p_prazo_devolucao date,
  p_data_retirada date default current_date
)
returns public.emprestimos
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_exemplar public.exemplares%rowtype;
  v_pessoa public.pessoas%rowtype;
  v_emprestimo public.emprestimos%rowtype;
begin
  if not public.can_access_library_module('biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  if p_data_retirada is null or p_prazo_devolucao is null or p_prazo_devolucao < p_data_retirada then
    raise check_violation using message = 'O prazo deve ser igual ou posterior à retirada.';
  end if;

  select * into v_exemplar from public.exemplares where id = p_exemplar_id for update;
  if not found or v_exemplar.situacao is distinct from 'disponivel' then
    raise check_violation using message = 'O exemplar não está disponível para empréstimo.';
  end if;
  select * into v_pessoa from public.pessoas where id = p_pessoa_id;
  if not found or v_pessoa.status is distinct from 'ativo' then
    raise check_violation using message = 'A pessoa não está ativa para empréstimo.';
  end if;

  insert into public.emprestimos (exemplar_id, pessoa_id, data_retirada, prazo_devolucao, status)
  values (p_exemplar_id, p_pessoa_id, p_data_retirada, p_prazo_devolucao, 'em_aberto')
  returning * into v_emprestimo;

  update public.exemplares set situacao = 'emprestado' where id = p_exemplar_id;
  return v_emprestimo;
end;
$$;

create or replace function public.library_return_loan(p_emprestimo_id uuid)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_emprestimo public.emprestimos%rowtype;
  v_exemplar public.exemplares%rowtype;
  v_reserva_id uuid;
begin
  if not public.can_access_library_module('biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;

  select * into v_emprestimo from public.emprestimos where id = p_emprestimo_id for update;
  if not found or v_emprestimo.status is distinct from 'em_aberto' then
    raise check_violation using message = 'O empréstimo não está aberto.';
  end if;
  select * into v_exemplar from public.exemplares where id = v_emprestimo.exemplar_id for update;
  if not found then
    raise check_violation using message = 'O exemplar do empréstimo não existe.';
  end if;

  update public.emprestimos
    set status = 'devolvido', data_devolucao = current_date
    where id = p_emprestimo_id;

  select id into v_reserva_id
    from public.reservas
    where obra_id = v_exemplar.obra_id
      and status = 'aguardando'
      and exemplar_id is null
    order by posicao_fila nulls last, criado_em, id
    limit 1
    for update skip locked;

  if v_reserva_id is null then
    update public.exemplares set situacao = 'disponivel' where id = v_exemplar.id;
  else
    update public.reservas
      set status = 'confirmado', exemplar_id = v_exemplar.id
      where id = v_reserva_id;
    update public.exemplares set situacao = 'reservado' where id = v_exemplar.id;
  end if;

  return true;
end;
$$;

create or replace function public.library_create_reservation(p_pessoa_id uuid, p_obra_id uuid)
returns public.reservas
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_pessoa public.pessoas%rowtype;
  v_reserva public.reservas%rowtype;
  v_posicao integer;
begin
  if not public.can_access_library_module('biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;

  perform 1 from public.obras where id = p_obra_id and ativo is true for update;
  if not found then
    raise check_violation using message = 'A obra não existe ou está inativa.';
  end if;
  select * into v_pessoa from public.pessoas where id = p_pessoa_id;
  if not found or v_pessoa.status is distinct from 'ativo' then
    raise check_violation using message = 'A pessoa não está ativa para reserva.';
  end if;
  if exists (
    select 1 from public.reservas
    where obra_id = p_obra_id and pessoa_id = p_pessoa_id
      and status in ('aguardando', 'confirmado')
  ) then
    raise unique_violation using message = 'A pessoa já possui uma reserva ativa para esta obra.';
  end if;

  select coalesce(max(posicao_fila), 0) + 1 into v_posicao
    from public.reservas where obra_id = p_obra_id and status = 'aguardando';
  insert into public.reservas (pessoa_id, obra_id, posicao_fila, status)
    values (p_pessoa_id, p_obra_id, v_posicao, 'aguardando')
    returning * into v_reserva;
  return v_reserva;
end;
$$;

create or replace function public.library_cancel_reservation(p_reserva_id uuid)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_reserva public.reservas%rowtype;
begin
  if not public.can_access_library_module('biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;

  select * into v_reserva from public.reservas where id = p_reserva_id for update;
  if not found or v_reserva.status is distinct from 'aguardando' then
    raise check_violation using message = 'Apenas reservas aguardando podem ser canceladas.';
  end if;
  perform 1 from public.obras where id = v_reserva.obra_id for update;
  update public.reservas set status = 'cancelado' where id = p_reserva_id;

  with fila as (
    select id, row_number() over (order by posicao_fila nulls last, criado_em, id)::integer as nova_posicao
    from public.reservas where obra_id = v_reserva.obra_id and status = 'aguardando'
  )
  update public.reservas reserva
    set posicao_fila = fila.nova_posicao
    from fila where reserva.id = fila.id;

  return true;
end;
$$;

create or replace function public.library_confirm_reservation(p_reserva_id uuid, p_exemplar_id uuid)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_reserva public.reservas%rowtype;
  v_exemplar public.exemplares%rowtype;
  v_primeira_reserva_id uuid;
begin
  if not public.can_access_library_module('biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;

  select * into v_exemplar from public.exemplares where id = p_exemplar_id for update;
  if not found or v_exemplar.situacao is distinct from 'disponivel' then
    raise check_violation using message = 'O exemplar não está disponível para esta reserva.';
  end if;
  select * into v_reserva from public.reservas where id = p_reserva_id for update;
  if not found or v_reserva.status is distinct from 'aguardando' or v_exemplar.obra_id is distinct from v_reserva.obra_id then
    raise check_violation using message = 'A reserva não está aguardando ou pertence a outra obra.';
  end if;
  select id into v_primeira_reserva_id
    from public.reservas
    where obra_id = v_reserva.obra_id
      and status = 'aguardando'
      and exemplar_id is null
    order by posicao_fila nulls last, criado_em, id
    limit 1;
  if v_primeira_reserva_id is distinct from v_reserva.id then
    raise check_violation using message = 'A reserva deve respeitar a ordem da fila.';
  end if;

  update public.reservas
    set status = 'confirmado', exemplar_id = p_exemplar_id
    where id = p_reserva_id;
  update public.exemplares set situacao = 'reservado' where id = p_exemplar_id;
  return true;
end;
$$;

revoke all on function public.library_create_loan(uuid, uuid, date, date) from public, anon;
revoke all on function public.library_return_loan(uuid) from public, anon;
revoke all on function public.library_create_reservation(uuid, uuid) from public, anon;
revoke all on function public.library_cancel_reservation(uuid) from public, anon;
revoke all on function public.library_confirm_reservation(uuid, uuid) from public, anon;
grant execute on function public.library_create_loan(uuid, uuid, date, date) to authenticated;
grant execute on function public.library_return_loan(uuid) to authenticated;
grant execute on function public.library_create_reservation(uuid, uuid) to authenticated;
grant execute on function public.library_cancel_reservation(uuid) to authenticated;
grant execute on function public.library_confirm_reservation(uuid, uuid) to authenticated;

commit;
