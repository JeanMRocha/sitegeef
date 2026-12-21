begin;

create table if not exists public.biblioteca_configuracoes (
  id boolean primary key default true check (id is true),
  prazo_padrao_dias integer not null default 14 check (prazo_padrao_dias between 1 and 365),
  max_renovacoes integer not null default 1 check (max_renovacoes between 0 and 20),
  exige_associacao_ativa boolean not null default false,
  atualizado_por uuid references auth.users(id) on delete set null,
  atualizado_em timestamptz not null default now()
);

insert into public.biblioteca_configuracoes (id) values (true) on conflict (id) do nothing;
alter table public.biblioteca_configuracoes enable row level security;
revoke all on public.biblioteca_configuracoes from anon, authenticated;
grant select, update on public.biblioteca_configuracoes to authenticated;
drop policy if exists biblioteca_configuracoes_staff on public.biblioteca_configuracoes;
create policy biblioteca_configuracoes_staff
  on public.biblioteca_configuracoes for all to authenticated
  using (public.can_access_library_module('biblioteca'))
  with check (public.can_access_library_module('biblioteca'));

alter table public.emprestimos
  add column if not exists renovacoes integer not null default 0 check (renovacoes >= 0);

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
  v_exige_associacao boolean;
begin
  if not public.can_access_library_module('biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  if p_data_retirada is null or p_prazo_devolucao is null or p_prazo_devolucao < p_data_retirada then
    raise check_violation using message = 'O prazo deve ser igual ou posterior à retirada.';
  end if;

  select exige_associacao_ativa into v_exige_associacao from public.biblioteca_configuracoes where id is true;
  select * into v_exemplar from public.exemplares where id = p_exemplar_id for update;
  if not found or v_exemplar.situacao is distinct from 'disponivel' then
    raise check_violation using message = 'O exemplar não está disponível para empréstimo.';
  end if;
  select * into v_pessoa from public.pessoas where id = p_pessoa_id;
  if not found or v_pessoa.status is distinct from 'ativo' then
    raise check_violation using message = 'A pessoa não está ativa para empréstimo.';
  end if;
  if coalesce(v_exige_associacao, false) and not exists (
    select 1 from public.biblioteca_associacoes
    where pessoa_id = p_pessoa_id and status = 'ativo'
      and (inicio_em is null or inicio_em <= p_data_retirada)
      and (fim_em is null or fim_em >= p_data_retirada)
  ) then
    raise check_violation using message = 'É necessária uma associação ativa à Biblioteca.';
  end if;

  insert into public.emprestimos (exemplar_id, pessoa_id, data_retirada, prazo_devolucao, status)
  values (p_exemplar_id, p_pessoa_id, p_data_retirada, p_prazo_devolucao, 'em_aberto')
  returning * into v_emprestimo;
  update public.exemplares set situacao = 'emprestado' where id = p_exemplar_id;
  return v_emprestimo;
end;
$$;

create or replace function public.library_renew_loan(p_emprestimo_id uuid, p_novo_prazo date, p_observacao text default null)
returns public.emprestimos
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_emprestimo public.emprestimos%rowtype;
  v_limite integer;
  v_exige_associacao boolean;
begin
  if not public.can_access_library_module('biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  select * into v_emprestimo from public.emprestimos where id = p_emprestimo_id for update;
  if not found or v_emprestimo.status is distinct from 'em_aberto' then
    raise check_violation using message = 'O empréstimo não está aberto.';
  end if;
  select max_renovacoes, exige_associacao_ativa into v_limite, v_exige_associacao
    from public.biblioteca_configuracoes where id is true;
  if v_emprestimo.renovacoes >= coalesce(v_limite, 1) then
    raise check_violation using message = 'O limite de renovações foi atingido.';
  end if;
  if p_novo_prazo is null or p_novo_prazo <= v_emprestimo.prazo_devolucao then
    raise check_violation using message = 'O novo prazo deve ser posterior ao prazo atual.';
  end if;
  if coalesce(v_exige_associacao, false) and not exists (
    select 1 from public.biblioteca_associacoes
    where pessoa_id = v_emprestimo.pessoa_id and status = 'ativo'
      and (inicio_em is null or inicio_em <= current_date)
      and (fim_em is null or fim_em >= current_date)
  ) then
    raise check_violation using message = 'É necessária uma associação ativa para renovar.';
  end if;
  update public.emprestimos
    set prazo_devolucao = p_novo_prazo,
        renovacoes = renovacoes + 1,
        observacao = case when nullif(trim(p_observacao), '') is null then observacao else trim(p_observacao) end
    where id = p_emprestimo_id returning * into v_emprestimo;
  return v_emprestimo;
end;
$$;

revoke all on function public.library_renew_loan(uuid, date, text) from public, anon;
grant execute on function public.library_renew_loan(uuid, date, text) to authenticated;

commit;
