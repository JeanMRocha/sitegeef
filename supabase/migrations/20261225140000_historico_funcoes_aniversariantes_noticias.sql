begin;

-- 1) Auditoria imutável do histórico de funções de cada tarefeiro
create table if not exists public.tarefeiro_funcao_historico (
  id uuid primary key default gen_random_uuid(),
  tarefeiro_funcao_id uuid,
  pessoa_id uuid not null references public.pessoas(id) on delete cascade,
  funcao_id uuid not null references public.funcoes(id) on delete restrict,
  operacao text not null check (operacao in ('INSERT', 'UPDATE', 'DELETE')),
  habilitado_anterior boolean,
  habilitado_novo boolean,
  desde_anterior date,
  desde_novo date,
  ate_anterior date,
  ate_novo date,
  observacao text,
  alterado_por uuid references auth.users(id) on delete set null,
  criado_em timestamptz not null default now()
);

create index if not exists tarefeiro_funcao_historico_pessoa_idx
  on public.tarefeiro_funcao_historico (pessoa_id, criado_em desc);
create index if not exists tarefeiro_funcao_historico_funcao_idx
  on public.tarefeiro_funcao_historico (funcao_id, criado_em desc);

alter table public.tarefeiro_funcao_historico enable row level security;
revoke all on public.tarefeiro_funcao_historico from anon, authenticated;
grant select on public.tarefeiro_funcao_historico to authenticated;
drop policy if exists tarefeiro_funcao_historico_select on public.tarefeiro_funcao_historico;
create policy tarefeiro_funcao_historico_select
  on public.tarefeiro_funcao_historico for select to authenticated
  using (
    public.has_system_permission('pode_pessoas')
    or public.has_system_permission('pode_escalas')
    or public.has_system_permission('pode_gerenciar_tarefas')
  );

create or replace function public.tarefeiro_funcao_historico_imutavel()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  raise exception 'O histórico auditado de funções é imutável.';
end;
$$;

drop trigger if exists tarefeiro_funcao_historico_no_delete on public.tarefeiro_funcao_historico;
create trigger tarefeiro_funcao_historico_no_delete
  before delete or update on public.tarefeiro_funcao_historico
  for each row execute function public.tarefeiro_funcao_historico_imutavel();

create or replace function public.audit_tarefeiro_funcoes_changes()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.tarefeiro_funcao_historico (
      tarefeiro_funcao_id, pessoa_id, funcao_id, operacao,
      habilitado_novo, desde_novo, ate_novo, observacao, alterado_por
    ) values (
      new.id, new.pessoa_id, new.funcao_id, 'INSERT',
      new.habilitado, new.desde, new.ate, new.observacao, auth.uid()
    );
    return new;
  elsif tg_op = 'UPDATE' then
    insert into public.tarefeiro_funcao_historico (
      tarefeiro_funcao_id, pessoa_id, funcao_id, operacao,
      habilitado_anterior, habilitado_novo,
      desde_anterior, desde_novo,
      ate_anterior, ate_novo,
      observacao, alterado_por
    ) values (
      new.id, new.pessoa_id, new.funcao_id, 'UPDATE',
      old.habilitado, new.habilitado,
      old.desde, new.desde,
      old.ate, new.ate,
      new.observacao, auth.uid()
    );
    return new;
  elsif tg_op = 'DELETE' then
    insert into public.tarefeiro_funcao_historico (
      tarefeiro_funcao_id, pessoa_id, funcao_id, operacao,
      habilitado_anterior, desde_anterior, ate_anterior, observacao, alterado_por
    ) values (
      old.id, old.pessoa_id, old.funcao_id, 'DELETE',
      old.habilitado, old.desde, old.ate, old.observacao, auth.uid()
    );
    return old;
  end if;
  return null;
end;
$$;

drop trigger if exists tarefeiro_funcoes_audit_trg on public.tarefeiro_funcoes;
create trigger tarefeiro_funcoes_audit_trg
  after insert or update or delete on public.tarefeiro_funcoes
  for each row execute function public.audit_tarefeiro_funcoes_changes();

-- 2) RPC de Aniversariantes do Mês (minimização LGPD: apenas nome, dia e mês)
create or replace function public.pessoas_aniversariantes_mes(p_mes integer default null)
returns table (
  pessoa_id uuid,
  nome text,
  dia integer,
  mes integer
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_mes integer := coalesce(p_mes, extract(month from current_date)::integer);
begin
  if auth.uid() is null or not (
    public.has_system_permission('pode_pessoas')
    or public.has_system_permission('pode_escalas')
    or public.has_system_permission('pode_gerenciar_tarefas')
  ) then
    raise insufficient_privilege using message = 'Permissão insuficiente para consultar aniversariantes.';
  end if;
  if v_mes < 1 or v_mes > 12 then
    raise check_violation using message = 'Informe um mês válido entre 1 e 12.';
  end if;

  return query
    select
      p.id as pessoa_id,
      p.nome,
      extract(day from p.data_nascimento)::integer as dia,
      extract(month from p.data_nascimento)::integer as mes
    from public.pessoas p
    where p.status = 'ativo'
      and p.data_nascimento is not null
      and extract(month from p.data_nascimento)::integer = v_mes
    order by extract(day from p.data_nascimento)::integer asc, p.nome asc;
end;
$$;
revoke all on function public.pessoas_aniversariantes_mes(integer) from public, anon;
grant execute on function public.pessoas_aniversariantes_mes(integer) to authenticated;

-- 3) Leitura pública de notícias/publicações publicadas (sem expor has_system_permission a anon)
alter table public.publicacoes enable row level security;
drop policy if exists publicacoes_public_read on public.publicacoes;
create policy publicacoes_public_read
  on public.publicacoes for select to anon, authenticated
  using (status = 'publicado');
drop policy if exists publicacoes_editor_read on public.publicacoes;
create policy publicacoes_editor_read
  on public.publicacoes for select to authenticated
  using (public.has_system_permission('pode_publicar'));

grant select on public.publicacoes to anon, authenticated;

commit;
