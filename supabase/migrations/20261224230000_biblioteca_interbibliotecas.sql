begin;

create table public.biblioteca_instituicoes_interbibliotecas (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(btrim(nome)) between 2 and 160),
  sigla text check (sigla is null or length(btrim(sigla)) between 2 and 20),
  email text check (email is null or length(btrim(email)) <= 254),
  telefone text check (telefone is null or length(btrim(telefone)) <= 40),
  observacao text check (observacao is null or length(observacao) <= 1000),
  ativo boolean not null default true,
  criado_por uuid not null default auth.uid() references auth.users(id),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create unique index biblioteca_interbibliotecas_instituicao_nome_uniq
  on public.biblioteca_instituicoes_interbibliotecas (lower(btrim(nome)));

create table public.biblioteca_solicitacoes_interbibliotecas (
  id uuid primary key default gen_random_uuid(),
  instituicao_id uuid not null references public.biblioteca_instituicoes_interbibliotecas(id),
  direcao text not null check (direcao in ('entrada', 'saida')),
  pessoa_id uuid references public.pessoas(id),
  obra_id uuid references public.obras(id),
  exemplar_id uuid references public.exemplares(id),
  titulo_referencia text not null check (length(btrim(titulo_referencia)) between 1 and 300),
  autor_referencia text check (autor_referencia is null or length(autor_referencia) <= 300),
  isbn_referencia text check (isbn_referencia is null or length(isbn_referencia) <= 32),
  status text not null default 'solicitada'
    check (status in ('solicitada', 'em_analise', 'aprovada', 'em_transito', 'recebida', 'devolvida', 'recusada', 'cancelada')),
  data_prevista_retorno date,
  data_envio date,
  data_recebimento date,
  data_devolucao date,
  observacao text check (observacao is null or length(observacao) <= 2000),
  criado_por uuid not null default auth.uid() references auth.users(id),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  check (data_recebimento is null or data_envio is null or data_recebimento >= data_envio),
  check (data_devolucao is null or data_recebimento is null or data_devolucao >= data_recebimento),
  check (direcao <> 'entrada' or exemplar_id is not null or obra_id is not null)
);

create table public.biblioteca_interbibliotecas_eventos (
  id bigint generated always as identity primary key,
  solicitacao_id uuid not null references public.biblioteca_solicitacoes_interbibliotecas(id),
  ator_id uuid not null default auth.uid() references auth.users(id),
  acao text not null check (length(acao) between 2 and 40),
  status_anterior text,
  status_novo text not null,
  motivo text check (motivo is null or length(motivo) <= 1000),
  realizado_em timestamptz not null default now()
);

create index biblioteca_interbibliotecas_status_data_idx
  on public.biblioteca_solicitacoes_interbibliotecas (status, criado_em desc);
create index biblioteca_interbibliotecas_instituicao_idx
  on public.biblioteca_solicitacoes_interbibliotecas (instituicao_id, direcao, status, criado_em desc);
create index biblioteca_interbibliotecas_eventos_solicitacao_idx
  on public.biblioteca_interbibliotecas_eventos (solicitacao_id, realizado_em, id);

alter table public.biblioteca_instituicoes_interbibliotecas enable row level security;
alter table public.biblioteca_solicitacoes_interbibliotecas enable row level security;
alter table public.biblioteca_interbibliotecas_eventos enable row level security;

create policy biblioteca_interbibliotecas_instituicoes_consulta
  on public.biblioteca_instituicoes_interbibliotecas for select to authenticated
  using (public.has_system_permission('pode_biblioteca_consultar'));
create policy biblioteca_interbibliotecas_solicitacoes_consulta
  on public.biblioteca_solicitacoes_interbibliotecas for select to authenticated
  using (public.has_system_permission('pode_biblioteca_consultar'));
create policy biblioteca_interbibliotecas_eventos_consulta
  on public.biblioteca_interbibliotecas_eventos for select to authenticated
  using (public.has_system_permission('pode_biblioteca_consultar'));

revoke all on public.biblioteca_instituicoes_interbibliotecas,
  public.biblioteca_solicitacoes_interbibliotecas,
  public.biblioteca_interbibliotecas_eventos from anon, authenticated;
grant select on public.biblioteca_instituicoes_interbibliotecas,
  public.biblioteca_solicitacoes_interbibliotecas,
  public.biblioteca_interbibliotecas_eventos to authenticated;

create or replace function public.biblioteca_interbibliotecas_criar_instituicao(
  p_nome text, p_sigla text default null, p_email text default null,
  p_telefone text default null, p_observacao text default null
)
returns uuid language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare v_id uuid;
begin
  if auth.uid() is null or not public.has_system_permission('pode_biblioteca_operar') then
    raise insufficient_privilege using message = 'Permissão para operar a Biblioteca necessária.';
  end if;
  if length(btrim(coalesce(p_nome, ''))) not between 2 and 160
    or length(coalesce(p_sigla, '')) > 20
    or length(coalesce(p_email, '')) > 254
    or length(coalesce(p_telefone, '')) > 40
    or length(coalesce(p_observacao, '')) > 1000 then
    raise check_violation using message = 'Dados da instituição interbibliotecas inválidos.';
  end if;
  insert into public.biblioteca_instituicoes_interbibliotecas (nome, sigla, email, telefone, observacao)
  values (btrim(p_nome), nullif(btrim(p_sigla), ''), nullif(btrim(p_email), ''),
    nullif(btrim(p_telefone), ''), nullif(btrim(p_observacao), ''))
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.biblioteca_interbibliotecas_criar_solicitacao(
  p_instituicao_id uuid, p_direcao text, p_titulo text, p_autor text default null,
  p_isbn text default null, p_pessoa_id uuid default null, p_obra_id uuid default null,
  p_exemplar_id uuid default null, p_data_prevista_retorno date default null,
  p_observacao text default null
)
returns uuid language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare v_id uuid;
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
  if p_exemplar_id is not null and not exists (
    select 1 from public.exemplares exemplar join public.obras obra on obra.id = exemplar.obra_id
    where exemplar.id = p_exemplar_id and (p_obra_id is null or exemplar.obra_id = p_obra_id) and obra.ativo
  ) then raise check_violation using message = 'O exemplar informado não pertence a uma obra ativa.'; end if;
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
declare v_item public.biblioteca_solicitacoes_interbibliotecas%rowtype; v_acao text;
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

revoke all on function public.biblioteca_interbibliotecas_criar_instituicao(text, text, text, text, text) from public, anon;
revoke all on function public.biblioteca_interbibliotecas_criar_solicitacao(uuid, text, text, text, text, uuid, uuid, uuid, date, text) from public, anon;
revoke all on function public.biblioteca_interbibliotecas_transicionar(uuid, text, text, date) from public, anon;
grant execute on function public.biblioteca_interbibliotecas_criar_instituicao(text, text, text, text, text) to authenticated;
grant execute on function public.biblioteca_interbibliotecas_criar_solicitacao(uuid, text, text, text, text, uuid, uuid, uuid, date, text) to authenticated;
grant execute on function public.biblioteca_interbibliotecas_transicionar(uuid, text, text, date) to authenticated;

commit;
