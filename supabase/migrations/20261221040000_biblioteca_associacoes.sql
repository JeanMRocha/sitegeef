begin;

create table public.biblioteca_associacoes (
  id uuid primary key default gen_random_uuid(),
  pessoa_id uuid not null references public.pessoas(id) on delete restrict,
  status text not null default 'ativo' check (status in ('ativo', 'suspenso', 'encerrado')),
  inicio_em date not null default current_date,
  fim_em date,
  observacoes text,
  criado_por uuid references auth.users(id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  check (fim_em is null or fim_em >= inicio_em)
);

create unique index biblioteca_associacao_ativa_pessoa_uidx
  on public.biblioteca_associacoes (pessoa_id) where status = 'ativo';
create index biblioteca_associacoes_pessoa_historico_idx
  on public.biblioteca_associacoes (pessoa_id, inicio_em desc);

alter table public.biblioteca_associacoes enable row level security;
revoke all on public.biblioteca_associacoes from anon, authenticated;

create or replace function public.biblioteca_buscar_pessoas_associacao(p_busca text default null)
returns table (id uuid, nome text, status public.status_pessoa)
language plpgsql stable security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if not public.can_access_library_module('biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  return query
    select pessoa.id, pessoa.nome, pessoa.status
    from public.pessoas pessoa
    where pessoa.status = 'ativo'
      and (nullif(trim(p_busca), '') is null or pessoa.nome ilike '%' || trim(p_busca) || '%')
      and not exists (
        select 1 from public.biblioteca_associacoes associacao
        where associacao.pessoa_id = pessoa.id and associacao.status = 'ativo'
      )
    order by pessoa.nome
    limit 50;
end;
$$;

create or replace function public.biblioteca_listar_associacoes(p_busca text default null)
returns table (
  id uuid, pessoa_id uuid, nome text, status text, inicio_em date,
  fim_em date, observacoes text, criado_em timestamptz
)
language plpgsql stable security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if not public.can_access_library_module('biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  return query
    select associacao.id, associacao.pessoa_id, pessoa.nome, associacao.status,
      associacao.inicio_em, associacao.fim_em, associacao.observacoes, associacao.criado_em
    from public.biblioteca_associacoes associacao
    join public.pessoas pessoa on pessoa.id = associacao.pessoa_id
    where nullif(trim(p_busca), '') is null or pessoa.nome ilike '%' || trim(p_busca) || '%'
    order by (associacao.status = 'ativo') desc, pessoa.nome, associacao.inicio_em desc;
end;
$$;

create or replace function public.biblioteca_criar_associacao(
  p_pessoa_id uuid, p_inicio_em date default current_date,
  p_fim_em date default null, p_observacoes text default null
)
returns uuid
language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_id uuid;
begin
  if not public.can_access_library_module('biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  if not exists (select 1 from public.pessoas where id = p_pessoa_id and status = 'ativo') then
    raise check_violation using message = 'A pessoa precisa estar ativa no cadastro GEEF.';
  end if;
  insert into public.biblioteca_associacoes (pessoa_id, inicio_em, fim_em, observacoes, criado_por)
  values (p_pessoa_id, coalesce(p_inicio_em, current_date), p_fim_em, nullif(trim(p_observacoes), ''), auth.uid())
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.biblioteca_atualizar_associacao_status(p_id uuid, p_status text, p_fim_em date default null)
returns boolean
language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if not public.can_access_library_module('biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  if p_status not in ('ativo', 'suspenso', 'encerrado') then
    raise check_violation using message = 'Status inválido.';
  end if;
  update public.biblioteca_associacoes
  set status = p_status,
      fim_em = case when p_status = 'encerrado' then coalesce(p_fim_em, current_date) else p_fim_em end,
      atualizado_em = now()
  where id = p_id;
  return found;
end;
$$;

revoke all on function public.biblioteca_buscar_pessoas_associacao(text) from public, anon;
revoke all on function public.biblioteca_listar_associacoes(text) from public, anon;
revoke all on function public.biblioteca_criar_associacao(uuid, date, date, text) from public, anon;
revoke all on function public.biblioteca_atualizar_associacao_status(uuid, text, date) from public, anon;
grant execute on function public.biblioteca_buscar_pessoas_associacao(text) to authenticated;
grant execute on function public.biblioteca_listar_associacoes(text) to authenticated;
grant execute on function public.biblioteca_criar_associacao(uuid, date, date, text) to authenticated;
grant execute on function public.biblioteca_atualizar_associacao_status(uuid, text, date) to authenticated;

commit;
