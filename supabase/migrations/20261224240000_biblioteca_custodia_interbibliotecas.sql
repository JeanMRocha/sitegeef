begin;

insert into public.biblioteca_situacoes_exemplares
  (codigo, nome, impede_emprestimo, ignorar_inventario, controlado_circulacao, sistema, ativo)
values ('interbiblioteca', 'Em empréstimo interbibliotecas', true, false, true, true, true)
on conflict (codigo) do update set
  nome = excluded.nome,
  impede_emprestimo = true,
  controlado_circulacao = true,
  sistema = true,
  ativo = true,
  atualizado_em = now();

create or replace function public.biblioteca_interbibliotecas_criar_solicitacao(
  p_instituicao_id uuid, p_direcao text, p_titulo text, p_autor text default null,
  p_isbn text default null, p_pessoa_id uuid default null, p_obra_id uuid default null,
  p_exemplar_id uuid default null, p_data_prevista_retorno date default null,
  p_observacao text default null
)
returns uuid language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare v_id uuid; v_exemplar public.exemplares%rowtype;
begin
  if auth.uid() is null or not public.has_system_permission('pode_biblioteca_operar') then
    raise insufficient_privilege using message = 'Permissão para operar a Biblioteca necessária.';
  end if;
  if p_direcao not in ('entrada', 'saida') or length(btrim(coalesce(p_titulo, ''))) not between 1 and 300
    or length(coalesce(p_autor, '')) > 300 or length(coalesce(p_isbn, '')) > 32
    or length(coalesce(p_observacao, '')) > 2000 then
    raise check_violation using message = 'Dados da solicitação interbibliotecas inválidos.';
  end if;
  if not exists (select 1 from public.biblioteca_instituicoes_interbibliotecas where id = p_instituicao_id and ativo) then
    raise check_violation using message = 'A instituição não existe ou está inativa.';
  end if;
  if p_pessoa_id is not null and not exists (select 1 from public.pessoas where id = p_pessoa_id and status = 'ativo') then
    raise check_violation using message = 'A pessoa vinculada não está ativa.';
  end if;
  if p_direcao = 'entrada' and p_exemplar_id is null then
    raise check_violation using message = 'Selecione o exemplar GEEF que poderá ser emprestado à instituição.';
  end if;
  if p_exemplar_id is not null then
    select * into v_exemplar from public.exemplares where id = p_exemplar_id;
    if not found or (p_obra_id is not null and v_exemplar.obra_id is distinct from p_obra_id)
      or not exists (select 1 from public.obras where id = v_exemplar.obra_id and ativo) then
      raise check_violation using message = 'O exemplar informado não pertence a uma obra ativa.';
    end if;
    p_obra_id := v_exemplar.obra_id;
  elsif p_obra_id is not null and not exists (select 1 from public.obras where id = p_obra_id and ativo) then
    raise check_violation using message = 'A obra informada não existe ou está inativa.';
  end if;
  insert into public.biblioteca_solicitacoes_interbibliotecas (
    instituicao_id, direcao, pessoa_id, obra_id, exemplar_id, titulo_referencia,
    autor_referencia, isbn_referencia, data_prevista_retorno, observacao
  ) values (
    p_instituicao_id, p_direcao, p_pessoa_id, p_obra_id, p_exemplar_id,
    btrim(p_titulo), nullif(btrim(p_autor), ''), nullif(btrim(p_isbn), ''),
    p_data_prevista_retorno, nullif(btrim(p_observacao), '')
  ) returning id into v_id;
  insert into public.biblioteca_interbibliotecas_eventos (solicitacao_id, acao, status_novo)
  values (v_id, 'criada', 'solicitada');
  return v_id;
end;
$$;

create or replace function public.biblioteca_interbibliotecas_transicionar(
  p_solicitacao_id uuid, p_status text, p_motivo text default null, p_data date default current_date
)
returns boolean language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_item public.biblioteca_solicitacoes_interbibliotecas%rowtype;
  v_exemplar public.exemplares%rowtype;
  v_acao text;
begin
  if auth.uid() is null or not public.has_system_permission('pode_biblioteca_operar') then
    raise insufficient_privilege using message = 'Permissão para operar a Biblioteca necessária.';
  end if;
  if p_status not in ('em_analise', 'aprovada', 'em_transito', 'recebida', 'devolvida', 'recusada', 'cancelada')
    or length(coalesce(p_motivo, '')) > 1000 or p_data is null or p_data > current_date + 365 then
    raise check_violation using message = 'Transição interbibliotecas inválida.';
  end if;
  select * into v_item from public.biblioteca_solicitacoes_interbibliotecas where id = p_solicitacao_id for update;
  if not found then raise no_data_found using message = 'Solicitação interbibliotecas não encontrada.'; end if;
  if not ((v_item.status = 'solicitada' and p_status in ('em_analise', 'aprovada', 'recusada', 'cancelada'))
    or (v_item.status = 'em_analise' and p_status in ('aprovada', 'recusada', 'cancelada'))
    or (v_item.status = 'aprovada' and p_status in ('em_transito', 'cancelada'))
    or (v_item.status = 'em_transito' and p_status = 'recebida')
    or (v_item.status = 'recebida' and p_status = 'devolvida')) then
    raise check_violation using message = 'A transição de situação não é permitida.';
  end if;

  if p_status = 'aprovada' and v_item.direcao = 'entrada' then
    if v_item.exemplar_id is null then
      raise check_violation using message = 'Associe um exemplar GEEF antes de aprovar o empréstimo concedido.';
    end if;
    perform 1 from public.obras where id = v_item.obra_id for update;
    select * into v_exemplar from public.exemplares where id = v_item.exemplar_id for update;
    if not found or v_exemplar.situacao is distinct from 'disponivel'
      or not exists (
        select 1 from public.biblioteca_situacoes_exemplares status
        where status.codigo = v_exemplar.situacao and status.ativo
          and not status.impede_emprestimo and not status.controlado_circulacao
      ) then
      raise check_violation using message = 'O exemplar não está disponível para empréstimo interbibliotecas.';
    end if;
    if exists (select 1 from public.emprestimos where exemplar_id = v_exemplar.id and status = 'em_aberto') then
      raise check_violation using message = 'O exemplar tem um empréstimo local em aberto.';
    end if;
    if exists (
      select 1 from public.reservas reserva
      where reserva.status in ('aguardando', 'confirmado')
        and (reserva.exemplar_id = v_exemplar.id or (reserva.obra_id = v_exemplar.obra_id and reserva.status = 'aguardando'))
    ) then raise check_violation using message = 'O exemplar ou a obra participa da fila de reservas locais.'; end if;
    update public.exemplares set situacao = 'interbiblioteca' where id = v_exemplar.id;
  end if;

  if p_status = 'cancelada' and v_item.status = 'aprovada' and v_item.direcao = 'entrada' then
    update public.exemplares set situacao = 'disponivel'
    where id = v_item.exemplar_id and situacao = 'interbiblioteca';
    if not found then raise check_violation using message = 'A custódia do exemplar não corresponde à solicitação aprovada.'; end if;
  end if;

  if p_status = 'devolvida' and v_item.direcao = 'entrada' then
    update public.exemplares set situacao = 'disponivel'
    where id = v_item.exemplar_id and situacao = 'interbiblioteca';
    if not found then raise check_violation using message = 'O exemplar não está em custódia interbibliotecas.'; end if;
  end if;

  if p_status = 'devolvida' and p_data < coalesce(v_item.data_recebimento, v_item.criado_em::date) then
    raise check_violation using message = 'A devolução não pode anteceder o recebimento.';
  end if;
  update public.biblioteca_solicitacoes_interbibliotecas set
    status = p_status,
    data_envio = case when p_status = 'em_transito' then p_data else data_envio end,
    data_recebimento = case when p_status = 'recebida' then p_data else data_recebimento end,
    data_devolucao = case when p_status = 'devolvida' then p_data else data_devolucao end,
    atualizado_em = now()
  where id = p_solicitacao_id;
  v_acao := case when p_status in ('recusada', 'cancelada') then p_status else 'situacao_alterada' end;
  insert into public.biblioteca_interbibliotecas_eventos
    (solicitacao_id, acao, status_anterior, status_novo, motivo)
  values (p_solicitacao_id, v_acao, v_item.status, p_status, nullif(btrim(p_motivo), ''));
  return true;
end;
$$;

revoke all on function public.biblioteca_interbibliotecas_criar_solicitacao(uuid, text, text, text, text, uuid, uuid, uuid, date, text) from public, anon;
revoke all on function public.biblioteca_interbibliotecas_transicionar(uuid, text, text, date) from public, anon;
grant execute on function public.biblioteca_interbibliotecas_criar_solicitacao(uuid, text, text, text, text, uuid, uuid, uuid, date, text) to authenticated;
grant execute on function public.biblioteca_interbibliotecas_transicionar(uuid, text, text, date) to authenticated;

commit;
