begin;

alter table public.biblioteca_tipos_associacao
  add column vigencia_padrao_dias integer
    check (vigencia_padrao_dias is null or vigencia_padrao_dias between 1 and 3650);

drop function public.biblioteca_listar_tipos_associacao(boolean);
create function public.biblioteca_listar_tipos_associacao(p_incluir_inativos boolean default false)
returns table (id uuid, nome text, descricao text, ativo boolean, vigencia_padrao_dias integer)
language plpgsql stable security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if not public.can_access_library_module('biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  return query
    select tipo.id, tipo.nome, tipo.descricao, tipo.ativo, tipo.vigencia_padrao_dias
    from public.biblioteca_tipos_associacao tipo
    where p_incluir_inativos or tipo.ativo
    order by tipo.ativo desc, tipo.nome;
end;
$$;

create or replace function public.biblioteca_criar_tipo_associacao_v2(
  p_nome text, p_descricao text default null, p_vigencia_padrao_dias integer default null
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
  if length(btrim(coalesce(p_nome, ''))) not between 2 and 120 then
    raise check_violation using message = 'O tipo deve ter entre 2 e 120 caracteres.';
  end if;
  if p_vigencia_padrao_dias is not null and p_vigencia_padrao_dias not between 1 and 3650 then
    raise check_violation using message = 'A vigência padrão deve estar entre 1 e 3650 dias.';
  end if;
  insert into public.biblioteca_tipos_associacao (nome, descricao, vigencia_padrao_dias)
  values (btrim(p_nome), nullif(btrim(p_descricao), ''), p_vigencia_padrao_dias)
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.biblioteca_definir_vigencia_tipo_associacao(
  p_id uuid, p_vigencia_padrao_dias integer
)
returns boolean
language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if not public.can_access_library_module('biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  if p_vigencia_padrao_dias is not null and p_vigencia_padrao_dias not between 1 and 3650 then
    raise check_violation using message = 'A vigência padrão deve estar entre 1 e 3650 dias.';
  end if;
  update public.biblioteca_tipos_associacao
  set vigencia_padrao_dias = p_vigencia_padrao_dias, atualizado_em = now()
  where id = p_id;
  return found;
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
declare
  v_id uuid;
  v_inicio date := coalesce(p_inicio_em, current_date);
  v_fim date := p_fim_em;
  v_dias integer;
begin
  if not public.can_access_library_module('biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  if not exists (select 1 from public.pessoas where id = p_pessoa_id and status = 'ativo') then
    raise check_violation using message = 'A pessoa precisa estar ativa no cadastro GEEF.';
  end if;
  if p_tipo_associacao_id is not null then
    select tipo.vigencia_padrao_dias into v_dias
    from public.biblioteca_tipos_associacao tipo
    where tipo.id = p_tipo_associacao_id and tipo.ativo;
    if not found then raise check_violation using message = 'O tipo de associação está indisponível.'; end if;
    if v_fim is null and v_dias is not null then v_fim := v_inicio + v_dias - 1; end if;
  end if;
  insert into public.biblioteca_associacoes (
    pessoa_id, inicio_em, fim_em, observacoes, tipo_associacao_id, criado_por
  ) values (
    p_pessoa_id, v_inicio, v_fim, nullif(btrim(p_observacoes), ''), p_tipo_associacao_id, auth.uid()
  ) returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.biblioteca_renovar_associacao(
  p_id uuid,
  p_inicio_em date,
  p_fim_em date,
  p_tipo_associacao_id uuid,
  p_observacoes text default null
)
returns uuid
language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_associacao public.biblioteca_associacoes%rowtype;
  v_inicio date := coalesce(p_inicio_em, current_date);
  v_fim date := p_fim_em;
  v_dias integer;
  v_novo_id uuid;
begin
  if not public.can_access_library_module('biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  select * into v_associacao from public.biblioteca_associacoes where id = p_id for update;
  if not found or v_associacao.status <> 'ativo' then
    raise check_violation using message = 'Somente associação ativa pode ser renovada.';
  end if;
  if v_inicio <= v_associacao.inicio_em then
    raise check_violation using message = 'A nova vigência deve começar depois do início atual.';
  end if;
  if v_associacao.fim_em is not null and v_inicio <= v_associacao.fim_em then
    raise check_violation using message = 'A nova vigência não pode se sobrepor à vigência atual.';
  end if;
  if v_inicio > current_date then
    raise check_violation using message = 'A nova vigência só pode começar hoje ou em data anterior.';
  end if;
  if v_fim is not null and v_fim < v_inicio then
    raise check_violation using message = 'O fim previsto deve ser igual ou posterior ao início.';
  end if;
  if not exists (select 1 from public.pessoas where id = v_associacao.pessoa_id and status = 'ativo') then
    raise check_violation using message = 'A pessoa precisa estar ativa no cadastro GEEF.';
  end if;
  if p_tipo_associacao_id is not null then
    select tipo.vigencia_padrao_dias into v_dias
    from public.biblioteca_tipos_associacao tipo
    where tipo.id = p_tipo_associacao_id and tipo.ativo;
    if not found then raise check_violation using message = 'O tipo de associação está indisponível.'; end if;
    if v_fim is null and v_dias is not null then v_fim := v_inicio + v_dias - 1; end if;
  end if;

  update public.biblioteca_associacoes
  set status = 'encerrado', fim_em = coalesce(fim_em, v_inicio - 1), atualizado_em = now()
  where id = v_associacao.id;
  insert into public.biblioteca_associacoes (
    pessoa_id, status, inicio_em, fim_em, observacoes, tipo_associacao_id, criado_por
  ) values (
    v_associacao.pessoa_id, 'ativo', v_inicio, v_fim,
    nullif(btrim(p_observacoes), ''), p_tipo_associacao_id, auth.uid()
  ) returning id into v_novo_id;
  return v_novo_id;
end;
$$;

revoke all on function public.biblioteca_criar_tipo_associacao_v2(text, text, integer) from public, anon;
revoke all on function public.biblioteca_definir_vigencia_tipo_associacao(uuid, integer) from public, anon;
revoke all on function public.biblioteca_listar_tipos_associacao(boolean) from public, anon;
grant execute on function public.biblioteca_criar_tipo_associacao_v2(text, text, integer) to authenticated;
grant execute on function public.biblioteca_definir_vigencia_tipo_associacao(uuid, integer) to authenticated;
grant execute on function public.biblioteca_listar_tipos_associacao(boolean) to authenticated;

commit;
