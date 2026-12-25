begin;

create table public.biblioteca_tipos_associacao (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(btrim(nome)) between 2 and 120),
  nome_normalizado text generated always as (lower(btrim(nome))) stored unique,
  descricao text,
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

alter table public.biblioteca_associacoes
  add column tipo_associacao_id uuid references public.biblioteca_tipos_associacao(id) on delete set null;

create index biblioteca_associacoes_tipo_status_idx
  on public.biblioteca_associacoes (tipo_associacao_id, status);

alter table public.biblioteca_tipos_associacao enable row level security;
revoke all on public.biblioteca_tipos_associacao from anon, authenticated;

create or replace function public.biblioteca_listar_tipos_associacao(p_incluir_inativos boolean default false)
returns table (id uuid, nome text, descricao text, ativo boolean)
language plpgsql stable security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if not public.can_access_library_module('biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  return query
    select tipo.id, tipo.nome, tipo.descricao, tipo.ativo
    from public.biblioteca_tipos_associacao tipo
    where p_incluir_inativos or tipo.ativo
    order by tipo.ativo desc, tipo.nome;
end;
$$;

create or replace function public.biblioteca_criar_tipo_associacao(p_nome text, p_descricao text default null)
returns uuid
language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare v_id uuid;
begin
  if not public.can_access_library_module('biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  if length(btrim(coalesce(p_nome, ''))) not between 2 and 120 then
    raise check_violation using message = 'O tipo deve ter entre 2 e 120 caracteres.';
  end if;
  insert into public.biblioteca_tipos_associacao (nome, descricao)
  values (btrim(p_nome), nullif(btrim(p_descricao), ''))
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.biblioteca_definir_tipo_associacao_ativo(p_id uuid, p_ativo boolean)
returns boolean
language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if not public.can_access_library_module('biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  update public.biblioteca_tipos_associacao
  set ativo = p_ativo, atualizado_em = now()
  where id = p_id;
  return found;
end;
$$;

create or replace function public.biblioteca_listar_associacoes_v2(p_busca text default null)
returns table (
  id uuid, pessoa_id uuid, nome text, status text, inicio_em date,
  fim_em date, observacoes text, criado_em timestamptz,
  tipo_associacao_id uuid, tipo_associacao_nome text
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
      associacao.inicio_em, associacao.fim_em, associacao.observacoes, associacao.criado_em,
      associacao.tipo_associacao_id, tipo.nome
    from public.biblioteca_associacoes associacao
    join public.pessoas pessoa on pessoa.id = associacao.pessoa_id
    left join public.biblioteca_tipos_associacao tipo on tipo.id = associacao.tipo_associacao_id
    where nullif(trim(p_busca), '') is null or pessoa.nome ilike '%' || trim(p_busca) || '%'
    order by (associacao.status = 'ativo') desc, pessoa.nome, associacao.inicio_em desc;
end;
$$;

create or replace function public.biblioteca_criar_associacao_v2(
  p_pessoa_id uuid, p_inicio_em date, p_fim_em date,
  p_observacoes text, p_tipo_associacao_id uuid
)
returns uuid
language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare v_id uuid;
begin
  if not public.can_access_library_module('biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  if not exists (select 1 from public.pessoas where id = p_pessoa_id and status = 'ativo') then
    raise check_violation using message = 'A pessoa precisa estar ativa no cadastro GEEF.';
  end if;
  if p_tipo_associacao_id is not null and not exists (
    select 1 from public.biblioteca_tipos_associacao where id = p_tipo_associacao_id and ativo
  ) then
    raise check_violation using message = 'O tipo de associação está indisponível.';
  end if;
  insert into public.biblioteca_associacoes (
    pessoa_id, inicio_em, fim_em, observacoes, tipo_associacao_id, criado_por
  ) values (
    p_pessoa_id, coalesce(p_inicio_em, current_date), p_fim_em,
    nullif(btrim(p_observacoes), ''), p_tipo_associacao_id, auth.uid()
  ) returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.biblioteca_atualizar_tipo_associacao(p_id uuid, p_tipo_associacao_id uuid)
returns boolean
language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if not public.can_access_library_module('biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  if p_tipo_associacao_id is not null
    and not exists (select 1 from public.biblioteca_tipos_associacao where id = p_tipo_associacao_id and ativo)
    and not exists (select 1 from public.biblioteca_associacoes where id = p_id and tipo_associacao_id = p_tipo_associacao_id) then
    raise check_violation using message = 'O tipo de associação está indisponível.';
  end if;
  update public.biblioteca_associacoes
  set tipo_associacao_id = p_tipo_associacao_id, atualizado_em = now()
  where id = p_id;
  return found;
end;
$$;

revoke all on function public.biblioteca_listar_tipos_associacao(boolean) from public, anon;
revoke all on function public.biblioteca_criar_tipo_associacao(text, text) from public, anon;
revoke all on function public.biblioteca_definir_tipo_associacao_ativo(uuid, boolean) from public, anon;
revoke all on function public.biblioteca_listar_associacoes_v2(text) from public, anon;
revoke all on function public.biblioteca_criar_associacao_v2(uuid, date, date, text, uuid) from public, anon;
revoke all on function public.biblioteca_atualizar_tipo_associacao(uuid, uuid) from public, anon;
grant execute on function public.biblioteca_listar_tipos_associacao(boolean) to authenticated;
grant execute on function public.biblioteca_criar_tipo_associacao(text, text) to authenticated;
grant execute on function public.biblioteca_definir_tipo_associacao_ativo(uuid, boolean) to authenticated;
grant execute on function public.biblioteca_listar_associacoes_v2(text) to authenticated;
grant execute on function public.biblioteca_criar_associacao_v2(uuid, date, date, text, uuid) to authenticated;
grant execute on function public.biblioteca_atualizar_tipo_associacao(uuid, uuid) to authenticated;

commit;
