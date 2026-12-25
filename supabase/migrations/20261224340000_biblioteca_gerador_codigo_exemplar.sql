begin;

create table public.biblioteca_padroes_codigo_exemplar (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  prefixo text not null default '',
  sufixo text not null default '',
  proximo_numero bigint not null default 1 check (proximo_numero > 0),
  largura_numero smallint not null check (largura_numero between 1 and 10),
  ativo boolean not null default true,
  criado_por uuid references auth.users(id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  constraint biblioteca_padroes_codigo_exemplar_nome_check check (
    length(btrim(nome)) between 2 and 80
  ),
  constraint biblioteca_padroes_codigo_exemplar_prefixo_check check (
    prefixo ~ '^[A-Z0-9._/-]{0,24}$'
  ),
  constraint biblioteca_padroes_codigo_exemplar_sufixo_check check (
    sufixo ~ '^[A-Z0-9._/-]{0,24}$'
  )
);

create unique index biblioteca_padroes_codigo_exemplar_nome_uidx
  on public.biblioteca_padroes_codigo_exemplar (lower(btrim(nome)));
create index biblioteca_padroes_codigo_exemplar_ativo_nome_idx
  on public.biblioteca_padroes_codigo_exemplar (lower(nome), id)
  where ativo;

alter table public.biblioteca_padroes_codigo_exemplar enable row level security;
revoke all on public.biblioteca_padroes_codigo_exemplar from public, anon, authenticated;
grant select on public.biblioteca_padroes_codigo_exemplar to authenticated;
create policy biblioteca_padroes_codigo_exemplar_consulta
  on public.biblioteca_padroes_codigo_exemplar for select to authenticated
  using (
    public.has_system_permission('pode_biblioteca_consultar')
    or public.has_system_permission('pode_biblioteca_operar')
  );

create or replace function public.biblioteca_padroes_codigo_exemplar_criar(
  p_nome text,
  p_prefixo text,
  p_sufixo text,
  p_largura_numero integer
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_id uuid;
  v_nome text := btrim(coalesce(p_nome, ''));
  v_prefixo text := upper(btrim(coalesce(p_prefixo, '')));
  v_sufixo text := upper(btrim(coalesce(p_sufixo, '')));
begin
  if auth.uid() is null or not public.has_system_permission('pode_biblioteca_operar') then
    raise exception 'Acesso negado' using errcode = '42501';
  end if;
  if length(v_nome) not between 2 and 80
    or v_prefixo !~ '^[A-Z0-9._/-]{0,24}$'
    or v_sufixo !~ '^[A-Z0-9._/-]{0,24}$'
    or p_largura_numero is null or p_largura_numero not between 1 and 10 then
    raise exception 'Defina nome, prefixo, sufixo e largura válidos para o padrão.' using errcode = '22023';
  end if;

  insert into public.biblioteca_padroes_codigo_exemplar (nome, prefixo, sufixo, largura_numero, criado_por)
  values (v_nome, v_prefixo, v_sufixo, p_largura_numero::smallint, auth.uid())
  returning id into v_id;
  return v_id;
exception
  when unique_violation then
    raise exception 'Já existe um padrão de código com este nome.' using errcode = '23505';
end;
$$;

create or replace function public.biblioteca_padroes_codigo_exemplar_definir_ativo(
  p_id uuid,
  p_ativo boolean
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if auth.uid() is null or not public.has_system_permission('pode_biblioteca_operar') then
    raise exception 'Acesso negado' using errcode = '42501';
  end if;
  update public.biblioteca_padroes_codigo_exemplar
  set ativo = p_ativo, atualizado_em = now()
  where id = p_id and ativo is distinct from p_ativo;
  return found;
end;
$$;

create or replace function public.biblioteca_gerar_exemplares_por_padrao(
  p_obra_id uuid,
  p_padrao_id uuid,
  p_quantidade integer,
  p_localizacao_id uuid default null,
  p_conservacao text default null,
  p_origem text default 'acervo'
)
returns table (exemplar_id uuid, codigo text)
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_padrao public.biblioteca_padroes_codigo_exemplar%rowtype;
  v_obra_ativa boolean;
  v_numero bigint;
  v_codigo text;
  v_id uuid;
  v_indice integer;
  v_origem text := lower(btrim(coalesce(p_origem, 'acervo')));
  v_conservacao text := nullif(btrim(coalesce(p_conservacao, '')), '');
begin
  if auth.uid() is null or not public.has_system_permission('pode_biblioteca_operar') then
    raise exception 'Acesso negado' using errcode = '42501';
  end if;
  if p_quantidade is null or p_quantidade not between 1 and 500 then
    raise exception 'A quantidade deve ficar entre 1 e 500 exemplares.' using errcode = '22023';
  end if;
  if v_origem not in ('acervo', 'compra', 'doacao') then
    raise exception 'Origem de exemplar inválida.' using errcode = '22023';
  end if;
  if v_conservacao is not null and v_conservacao not in ('excelente', 'bom', 'regular', 'danificado') then
    raise exception 'Conservação inválida.' using errcode = '22023';
  end if;

  select obra.ativo into v_obra_ativa
  from public.obras obra
  where obra.id = p_obra_id
  for share;
  if not found or v_obra_ativa is not true then
    raise exception 'Obra inexistente ou inativa.' using errcode = '22023';
  end if;
  if p_localizacao_id is not null and not exists (
    select 1 from public.biblioteca_localizacoes localizacao
    where localizacao.id = p_localizacao_id and localizacao.ativo
  ) then
    raise exception 'Selecione uma localização ativa.' using errcode = '22023';
  end if;

  -- Serializa a alocação entre padrões diferentes que possam gerar códigos coincidentes.
  perform pg_advisory_xact_lock(84173, 34000);
  select * into v_padrao
  from public.biblioteca_padroes_codigo_exemplar padrao
  where padrao.id = p_padrao_id and padrao.ativo
  for update;
  if not found then
    raise exception 'Padrão inexistente ou inativo.' using errcode = '22023';
  end if;

  v_numero := v_padrao.proximo_numero;
  for v_indice in 1..p_quantidade loop
    loop
      if length(v_numero::text) > v_padrao.largura_numero then
        raise exception 'A sequência deste padrão excedeu a largura configurada.' using errcode = '22003';
      end if;
      v_codigo := v_padrao.prefixo || lpad(v_numero::text, v_padrao.largura_numero, '0') || v_padrao.sufixo;
      exit when not exists (select 1 from public.exemplares exemplar where exemplar.codigo = v_codigo);
      v_numero := v_numero + 1;
    end loop;

    insert into public.exemplares (obra_id, codigo, conservacao, localizacao_id, origem, situacao)
    values (p_obra_id, v_codigo, v_conservacao, p_localizacao_id, v_origem, 'disponivel')
    returning id into v_id;
    exemplar_id := v_id;
    codigo := v_codigo;
    return next;
    v_numero := v_numero + 1;
  end loop;

  update public.biblioteca_padroes_codigo_exemplar
  set proximo_numero = v_numero, atualizado_em = now()
  where id = v_padrao.id;
end;
$$;

revoke all on function public.biblioteca_padroes_codigo_exemplar_criar(text, text, text, integer) from public, anon;
revoke all on function public.biblioteca_padroes_codigo_exemplar_definir_ativo(uuid, boolean) from public, anon;
revoke all on function public.biblioteca_gerar_exemplares_por_padrao(uuid, uuid, integer, uuid, text, text) from public, anon;
grant execute on function public.biblioteca_padroes_codigo_exemplar_criar(text, text, text, integer) to authenticated;
grant execute on function public.biblioteca_padroes_codigo_exemplar_definir_ativo(uuid, boolean) to authenticated;
grant execute on function public.biblioteca_gerar_exemplares_por_padrao(uuid, uuid, integer, uuid, text, text) to authenticated;

commit;
