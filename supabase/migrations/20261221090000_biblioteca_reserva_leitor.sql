begin;

drop policy if exists reservas_leitor_proprio_select on public.reservas;
create policy reservas_leitor_proprio_select on public.reservas
  for select to authenticated
  using (exists (
    select 1 from public.usuarios_sistema usuario
    where usuario.id = auth.uid() and usuario.pessoa_id = reservas.pessoa_id
  ));

create or replace function public.library_reader_create_reservation(p_obra_id uuid)
returns public.reservas
language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_pessoa_id uuid;
  v_reserva public.reservas%rowtype;
  v_posicao integer;
begin
  select pessoa_id into v_pessoa_id from public.usuarios_sistema where id = auth.uid();
  if v_pessoa_id is null then
    raise insufficient_privilege using message = 'Sua conta não está vinculada a uma pessoa GEEF.';
  end if;
  perform 1 from public.pessoas where id = v_pessoa_id and status = 'ativo';
  if not found then raise check_violation using message = 'O cadastro da pessoa está inativo.'; end if;
  perform 1 from public.obras where id = p_obra_id and ativo is true for update;
  if not found then raise check_violation using message = 'A obra não existe ou está inativa.'; end if;
  if exists (
    select 1 from public.reservas where pessoa_id = v_pessoa_id and obra_id = p_obra_id
      and status in ('aguardando', 'confirmado')
  ) then
    raise unique_violation using message = 'Você já possui uma reserva ativa para esta obra.';
  end if;
  select coalesce(max(posicao_fila), 0) + 1 into v_posicao
  from public.reservas where obra_id = p_obra_id and status = 'aguardando';
  insert into public.reservas (pessoa_id, obra_id, posicao_fila, status)
  values (v_pessoa_id, p_obra_id, v_posicao, 'aguardando') returning * into v_reserva;
  return v_reserva;
end;
$$;

create or replace function public.library_reader_cancel_reservation(p_reserva_id uuid)
returns boolean
language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_pessoa_id uuid;
  v_obra_id uuid;
begin
  select pessoa_id into v_pessoa_id from public.usuarios_sistema where id = auth.uid();
  if v_pessoa_id is null then raise insufficient_privilege using message = 'Conta sem vínculo com pessoa GEEF.'; end if;
  select obra_id into v_obra_id from public.reservas
  where id = p_reserva_id and pessoa_id = v_pessoa_id and status = 'aguardando' for update;
  if not found then raise check_violation using message = 'Reserva não encontrada ou não pode ser cancelada.'; end if;
  perform 1 from public.obras where id = v_obra_id for update;
  update public.reservas set status = 'cancelado' where id = p_reserva_id;
  with fila as (
    select id, row_number() over (order by posicao_fila nulls last, criado_em, id)::integer as nova_posicao
    from public.reservas where obra_id = v_obra_id and status = 'aguardando'
  )
  update public.reservas reserva set posicao_fila = fila.nova_posicao
  from fila where reserva.id = fila.id;
  return true;
end;
$$;

revoke all on function public.library_reader_create_reservation(uuid) from public, anon;
revoke all on function public.library_reader_cancel_reservation(uuid) from public, anon;
grant execute on function public.library_reader_create_reservation(uuid) to authenticated;
grant execute on function public.library_reader_cancel_reservation(uuid) to authenticated;

commit;
