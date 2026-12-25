begin;

insert into public.biblioteca_situacoes_exemplares
  (codigo, nome, impede_emprestimo, ignorar_inventario, controlado_circulacao, sistema, ativo)
values ('interbiblioteca_devolvida', 'Devolvido à instituição parceira', true, true, false, true, true)
on conflict (codigo) do update set
  nome = excluded.nome,
  impede_emprestimo = true,
  ignorar_inventario = true,
  controlado_circulacao = false,
  sistema = true,
  ativo = true,
  atualizado_em = now();

create table public.biblioteca_interbibliotecas_copias (
  solicitacao_id uuid primary key references public.biblioteca_solicitacoes_interbibliotecas(id) on delete restrict,
  exemplar_id uuid not null unique references public.exemplares(id) on delete restrict,
  recebido_em timestamptz not null default now(),
  recebido_por uuid not null default auth.uid() references auth.users(id),
  devolvido_em timestamptz,
  devolvido_por uuid references auth.users(id),
  check ((devolvido_em is null) = (devolvido_por is null))
);

create index biblioteca_interbibliotecas_copias_exemplar_idx
  on public.biblioteca_interbibliotecas_copias (exemplar_id, devolvido_em);

alter table public.biblioteca_interbibliotecas_copias enable row level security;
revoke all on public.biblioteca_interbibliotecas_copias from anon, authenticated;
grant select on public.biblioteca_interbibliotecas_copias to authenticated;
create policy biblioteca_interbibliotecas_copias_consulta
  on public.biblioteca_interbibliotecas_copias for select to authenticated
  using (public.has_system_permission('pode_biblioteca_consultar'));

create or replace function public.biblioteca_inventario_iniciar(
  p_titulo text, p_observacao text default null, p_localizacao_id uuid default null,
  p_assunto_id uuid default null, p_situacao_exemplar text default null
)
returns uuid language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare v_id uuid;
begin
  if auth.uid() is null or not public.has_system_permission('pode_biblioteca') then
    raise exception 'Acesso negado' using errcode = '42501';
  end if;
  if length(btrim(coalesce(p_titulo, ''))) not between 2 and 160 then
    raise exception 'Informe um título entre 2 e 160 caracteres' using errcode = '22023';
  end if;
  if p_localizacao_id is not null and not exists (select 1 from public.biblioteca_localizacoes where id = p_localizacao_id and ativo) then
    raise exception 'Localização de inventário inválida ou inativa' using errcode = '22023';
  end if;
  if p_assunto_id is not null and not exists (select 1 from public.catalogo_assuntos where id = p_assunto_id and ativo) then
    raise exception 'Assunto de inventário inválido ou inativo' using errcode = '22023';
  end if;
  if p_situacao_exemplar is not null and not exists (select 1 from public.biblioteca_situacoes_exemplares where codigo = p_situacao_exemplar and ativo) then
    raise exception 'Situação de exemplar inválida' using errcode = '22023';
  end if;
  insert into public.biblioteca_inventarios (titulo, iniciado_por, observacao, localizacao_id, assunto_id, situacao_exemplar)
  values (btrim(p_titulo), auth.uid(), nullif(btrim(p_observacao), ''), p_localizacao_id, p_assunto_id, p_situacao_exemplar)
  returning id into v_id;
  insert into public.biblioteca_inventario_itens (inventario_id, exemplar_id, codigo)
  select v_id, exemplar.id, exemplar.codigo
  from public.exemplares exemplar
  join public.obras obra on obra.id = exemplar.obra_id
  left join public.catalogo_livros livro on livro.id = obra.livro_id
  left join public.biblioteca_situacoes_exemplares situacao on situacao.codigo = exemplar.situacao
  where (p_localizacao_id is null or exemplar.localizacao_id = p_localizacao_id)
    and (p_assunto_id is null or livro.assunto_principal_id = p_assunto_id)
    and (p_situacao_exemplar is null or exemplar.situacao = p_situacao_exemplar)
    and coalesce(situacao.ignorar_inventario, false) is false
    and not exists (
      select 1 from public.biblioteca_interbibliotecas_copias copia
      where copia.exemplar_id = exemplar.id and copia.devolvido_em is null
    )
  order by exemplar.codigo;
  update public.biblioteca_inventarios set total_snapshot = (
    select count(*) from public.biblioteca_inventario_itens where inventario_id = v_id
  ) where id = v_id;
  return v_id;
end;
$$;
revoke all on function public.biblioteca_inventario_iniciar(text, text, uuid, uuid, text) from public, anon;
grant execute on function public.biblioteca_inventario_iniciar(text, text, uuid, uuid, text) to authenticated;

create or replace function public.biblioteca_interbibliotecas_transicionar(
  p_solicitacao_id uuid, p_status text, p_motivo text default null, p_data date default current_date
)
returns boolean language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_item public.biblioteca_solicitacoes_interbibliotecas%rowtype;
  v_exemplar public.exemplares%rowtype;
  v_obra public.obras%rowtype;
  v_parceiro text;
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
    if exists (select 1 from public.biblioteca_interbibliotecas_copias copia
      where copia.exemplar_id = v_exemplar.id and copia.devolvido_em is null) then
      raise check_violation using message = 'Uma cópia emprestada de instituição parceira não pode ser enviada a outra biblioteca.';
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

  if p_status = 'recebida' and v_item.direcao = 'saida' then
    select nome into v_parceiro from public.biblioteca_instituicoes_interbibliotecas where id = v_item.instituicao_id;
    select obra.* into v_obra
    from public.obras obra
    join public.catalogo_livros livro on livro.id = obra.livro_id
    where livro.chave_catalogo = public.book_catalog_key(v_item.titulo_referencia, v_item.autor_referencia, v_item.isbn_referencia)
      and obra.ativo and livro.ativo
    order by obra.criado_em, obra.id
    limit 1;
    if v_obra.id is null then
      select * into v_obra from public.library_create_work(
        v_item.titulo_referencia, v_item.autor_referencia, null, v_item.isbn_referencia, null, null, null, null
      );
    end if;
    if v_obra.id is null then raise check_violation using message = 'Não foi possível vincular a cópia recebida a uma obra ativa.'; end if;
    insert into public.exemplares (obra_id, codigo, situacao, origem, fornecedor, localizacao)
    values (
      v_obra.id,
      'IB-' || replace(v_item.id::text, '-', ''),
      'disponivel',
      'emprestimo_interbibliotecas',
      v_parceiro,
      'Empréstimo interbibliotecas'
    ) returning * into v_exemplar;
    insert into public.biblioteca_interbibliotecas_copias (solicitacao_id, exemplar_id)
    values (v_item.id, v_exemplar.id);
    insert into public.biblioteca_interbibliotecas_eventos
      (solicitacao_id, acao, status_anterior, status_novo, motivo)
    values (v_item.id, 'copia_temporaria_criada', 'em_transito', 'recebida', 'Exemplar temporário incluído na circulação da Biblioteca.');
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
  elsif p_status = 'devolvida' and v_item.direcao = 'saida' then
    select exemplar.* into v_exemplar
    from public.biblioteca_interbibliotecas_copias copia
    join public.exemplares exemplar on exemplar.id = copia.exemplar_id
    where copia.solicitacao_id = v_item.id and copia.devolvido_em is null
    for update of copia, exemplar;
    if v_exemplar.id is null then raise check_violation using message = 'A cópia temporária não está vinculada a esta solicitação.'; end if;
    if exists (select 1 from public.emprestimos where exemplar_id = v_exemplar.id and status = 'em_aberto') then
      raise check_violation using message = 'A cópia ainda tem empréstimo local em aberto.';
    end if;
    if exists (select 1 from public.reservas reserva where reserva.status in ('aguardando', 'confirmado')
      and (reserva.exemplar_id = v_exemplar.id or (reserva.obra_id = v_exemplar.obra_id and reserva.status = 'aguardando'))) then
      raise check_violation using message = 'A cópia ainda participa da fila de reservas local.';
    end if;
    update public.exemplares set situacao = 'interbiblioteca_devolvida' where id = v_exemplar.id;
    update public.biblioteca_interbibliotecas_copias
      set devolvido_em = now(), devolvido_por = auth.uid()
      where solicitacao_id = v_item.id and devolvido_em is null;
    if not found then raise check_violation using message = 'A devolução da cópia já foi registrada.'; end if;
    insert into public.biblioteca_interbibliotecas_eventos
      (solicitacao_id, acao, status_anterior, status_novo, motivo)
    values (v_item.id, 'copia_temporaria_devolvida', 'recebida', 'devolvida', nullif(btrim(p_motivo), ''));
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

revoke all on function public.biblioteca_interbibliotecas_transicionar(uuid, text, text, date) from public, anon;
grant execute on function public.biblioteca_interbibliotecas_transicionar(uuid, text, text, date) to authenticated;

commit;
