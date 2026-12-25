begin;

create or replace function public.library_create_loan(
  p_exemplar_id uuid, p_pessoa_id uuid, p_prazo_devolucao date, p_data_retirada date default current_date
)
returns public.emprestimos language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_exemplar public.exemplares%rowtype;
  v_pessoa public.pessoas%rowtype;
  v_emprestimo public.emprestimos%rowtype;
  v_reserva_id uuid;
  v_reserva_confirmada boolean := false;
  v_exige_associacao boolean;
  v_politica record;
  v_prazo_maximo date;
begin
  if not public.can_access_library_module('biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  if p_data_retirada is null or p_prazo_devolucao is null or p_prazo_devolucao < p_data_retirada then
    raise check_violation using message = 'O prazo deve ser igual ou posterior à retirada.';
  end if;

  select * into v_exemplar from public.exemplares where id = p_exemplar_id for update;
  if not found then raise check_violation using message = 'O exemplar não está disponível para empréstimo.'; end if;
  select reserva.id into v_reserva_id
    from public.reservas reserva
    where reserva.exemplar_id = p_exemplar_id
      and reserva.pessoa_id = p_pessoa_id
      and reserva.status = 'confirmado'
    for update;
  v_reserva_confirmada := found;

  if not exists (
    select 1 from public.biblioteca_situacoes_exemplares situacao
    where situacao.codigo = v_exemplar.situacao
      and situacao.ativo
      and (
        (not situacao.impede_emprestimo and not situacao.controlado_circulacao)
        or (v_reserva_confirmada and situacao.codigo = 'reservado')
      )
  ) then
    raise check_violation using message = 'O exemplar não está disponível para esta pessoa.';
  end if;

  select * into v_pessoa from public.pessoas where id = p_pessoa_id for update;
  if not found or v_pessoa.status is distinct from 'ativo' then
    raise check_violation using message = 'A pessoa não está ativa para empréstimo.';
  end if;
  select exige_associacao_ativa into v_exige_associacao
    from public.biblioteca_configuracoes where id is true;
  if coalesce(v_exige_associacao, false) and not exists (
    select 1 from public.biblioteca_associacoes
    where pessoa_id = p_pessoa_id and status = 'ativo'
      and (inicio_em is null or inicio_em <= p_data_retirada)
      and (fim_em is null or fim_em >= p_data_retirada)
  ) then
    raise check_violation using message = 'É necessária uma associação ativa à Biblioteca.';
  end if;

  select * into v_politica
    from public.biblioteca_obter_regra_circulacao_privada(p_pessoa_id, p_exemplar_id, p_data_retirada);
  v_prazo_maximo := public.library_calculate_due_date(p_data_retirada, v_politica.prazo_dias);
  if p_prazo_devolucao > v_prazo_maximo then
    raise check_violation using message = 'O prazo informado excede a regra de circulação aplicável.';
  end if;

  insert into public.emprestimos (exemplar_id, pessoa_id, data_retirada, prazo_devolucao, status)
    values (p_exemplar_id, p_pessoa_id, p_data_retirada, p_prazo_devolucao, 'em_aberto')
    returning * into v_emprestimo;
  if v_reserva_confirmada then
    update public.reservas set status = 'retirado' where id = v_reserva_id;
  end if;
  update public.exemplares set situacao = 'emprestado' where id = p_exemplar_id;
  return v_emprestimo;
end;
$$;

revoke all on function public.library_create_loan(uuid, uuid, date, date) from public, anon;
grant execute on function public.library_create_loan(uuid, uuid, date, date) to authenticated;

commit;
