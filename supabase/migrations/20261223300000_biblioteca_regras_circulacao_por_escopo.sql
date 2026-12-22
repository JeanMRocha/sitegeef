begin;

create table public.biblioteca_regras_circulacao (
  id uuid primary key default gen_random_uuid(),
  tipo_associacao_id uuid references public.biblioteca_tipos_associacao(id) on delete restrict,
  tipo_material_id uuid references public.catalogo_tipos_materiais(id) on delete restrict,
  colecao_id uuid references public.catalogo_colecoes(id) on delete restrict,
  prazo_dias integer not null check (prazo_dias between 1 and 365),
  max_renovacoes integer not null check (max_renovacoes between 0 and 20),
  limite_emprestimos_pessoa integer not null check (limite_emprestimos_pessoa between 0 and 100),
  criado_por uuid references auth.users(id) on delete set null,
  atualizado_por uuid references auth.users(id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  constraint biblioteca_regras_circulacao_escopo_check
    check (tipo_associacao_id is not null or tipo_material_id is not null or colecao_id is not null)
);

create unique index biblioteca_regras_circulacao_escopo_uidx
  on public.biblioteca_regras_circulacao (
    coalesce(tipo_associacao_id, '00000000-0000-0000-0000-000000000000'::uuid),
    coalesce(tipo_material_id, '00000000-0000-0000-0000-000000000000'::uuid),
    coalesce(colecao_id, '00000000-0000-0000-0000-000000000000'::uuid)
  );
create index biblioteca_regras_circulacao_material_idx
  on public.biblioteca_regras_circulacao (tipo_material_id) where tipo_material_id is not null;
create index biblioteca_regras_circulacao_colecao_idx
  on public.biblioteca_regras_circulacao (colecao_id) where colecao_id is not null;

create table public.biblioteca_regras_circulacao_eventos (
  id uuid primary key default gen_random_uuid(),
  regra_id uuid not null,
  evento text not null check (evento in ('criada', 'alterada', 'removida')),
  dados jsonb not null,
  ator_id uuid references auth.users(id) on delete set null,
  ocorrido_em timestamptz not null default now()
);
create index biblioteca_regras_circulacao_eventos_regra_idx
  on public.biblioteca_regras_circulacao_eventos (regra_id, ocorrido_em desc);

alter table public.biblioteca_regras_circulacao enable row level security;
alter table public.biblioteca_regras_circulacao_eventos enable row level security;
revoke all on public.biblioteca_regras_circulacao from anon, authenticated;
revoke all on public.biblioteca_regras_circulacao_eventos from anon, authenticated;
grant select on public.biblioteca_regras_circulacao, public.biblioteca_regras_circulacao_eventos to authenticated;
drop policy if exists biblioteca_regras_circulacao_staff on public.biblioteca_regras_circulacao;
create policy biblioteca_regras_circulacao_staff
  on public.biblioteca_regras_circulacao for select to authenticated
  using (public.can_access_library_module('biblioteca'));
drop policy if exists biblioteca_regras_circulacao_eventos_staff on public.biblioteca_regras_circulacao_eventos;
create policy biblioteca_regras_circulacao_eventos_staff
  on public.biblioteca_regras_circulacao_eventos for select to authenticated
  using (public.can_access_library_module('biblioteca'));

create or replace function public.biblioteca_auditar_regra_circulacao()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.biblioteca_regras_circulacao_eventos (regra_id, evento, dados, ator_id)
    values (new.id, 'criada', to_jsonb(new), auth.uid());
    return new;
  elsif tg_op = 'UPDATE' then
    insert into public.biblioteca_regras_circulacao_eventos (regra_id, evento, dados, ator_id)
    values (new.id, 'alterada', jsonb_build_object('antes', to_jsonb(old), 'depois', to_jsonb(new)), auth.uid());
    return new;
  end if;
  insert into public.biblioteca_regras_circulacao_eventos (regra_id, evento, dados, ator_id)
  values (old.id, 'removida', to_jsonb(old), auth.uid());
  return old;
end;
$$;
revoke all on function public.biblioteca_auditar_regra_circulacao() from public, anon, authenticated;
create trigger biblioteca_regras_circulacao_auditoria
  after insert or update or delete on public.biblioteca_regras_circulacao
  for each row execute function public.biblioteca_auditar_regra_circulacao();

create or replace function public.biblioteca_obter_regra_circulacao_privada(
  p_pessoa_id uuid, p_exemplar_id uuid, p_data date
)
returns table (prazo_dias integer, max_renovacoes integer, limite_emprestimos_pessoa integer, regra_id uuid)
language plpgsql stable security definer
set search_path = pg_catalog, public
as $$
declare
  v_prazo integer;
  v_renovacoes integer;
  v_limite integer;
  v_associacao_tipo uuid;
  v_material uuid;
  v_colecao uuid;
  v_regra public.biblioteca_regras_circulacao%rowtype;
begin
  select configuracao.prazo_padrao_dias, configuracao.max_renovacoes, configuracao.limite_emprestimos_pessoa
    into v_prazo, v_renovacoes, v_limite
  from public.biblioteca_configuracoes configuracao where configuracao.id is true;
  select associacao.tipo_associacao_id into v_associacao_tipo
  from public.biblioteca_associacoes associacao
  where associacao.pessoa_id = p_pessoa_id and associacao.status = 'ativo'
    and (associacao.inicio_em is null or associacao.inicio_em <= p_data)
    and (associacao.fim_em is null or associacao.fim_em >= p_data)
  order by associacao.inicio_em desc limit 1;
  select livro.tipo_material_id, livro.colecao_id into v_material, v_colecao
  from public.exemplares exemplar
  join public.obras obra on obra.id = exemplar.obra_id
  join public.catalogo_livros livro on livro.id = obra.livro_id
  where exemplar.id = p_exemplar_id;

  select regra.* into v_regra
  from public.biblioteca_regras_circulacao regra
  where (regra.tipo_associacao_id is null or regra.tipo_associacao_id = v_associacao_tipo)
    and (regra.tipo_material_id is null or regra.tipo_material_id = v_material)
    and (regra.colecao_id is null or regra.colecao_id = v_colecao)
  order by
    (regra.tipo_associacao_id is not null)::integer
      + (regra.tipo_material_id is not null)::integer
      + (regra.colecao_id is not null)::integer desc,
    (regra.tipo_associacao_id is not null) desc,
    (regra.tipo_material_id is not null) desc,
    regra.atualizado_em desc
  limit 1;

  return query select coalesce(v_regra.prazo_dias, v_prazo),
    coalesce(v_regra.max_renovacoes, v_renovacoes),
    coalesce(v_regra.limite_emprestimos_pessoa, v_limite), v_regra.id;
end;
$$;
revoke all on function public.biblioteca_obter_regra_circulacao_privada(uuid, uuid, date) from public, anon, authenticated;

create or replace function public.biblioteca_resolver_regras_circulacao(
  p_pessoa_id uuid, p_exemplar_id uuid, p_data date default current_date
)
returns table (prazo_dias integer, max_renovacoes integer, limite_emprestimos_pessoa integer, regra_id uuid)
language plpgsql stable security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if not public.can_access_library_module('biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  if p_pessoa_id is null or p_exemplar_id is null or p_data is null then
    raise check_violation using message = 'Pessoa, exemplar e data são obrigatórios para resolver a regra.';
  end if;
  return query select * from public.biblioteca_obter_regra_circulacao_privada(p_pessoa_id, p_exemplar_id, p_data);
end;
$$;

create or replace function public.biblioteca_listar_regras_circulacao()
returns table (
  id uuid, tipo_associacao_id uuid, tipo_associacao_nome text,
  tipo_material_id uuid, tipo_material_nome text, colecao_id uuid, colecao_nome text,
  prazo_dias integer, max_renovacoes integer, limite_emprestimos_pessoa integer
)
language plpgsql stable security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if not public.can_access_library_module('biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  return query
    select regra.id, regra.tipo_associacao_id, tipo.nome,
      regra.tipo_material_id, material.nome, regra.colecao_id, colecao.nome,
      regra.prazo_dias, regra.max_renovacoes, regra.limite_emprestimos_pessoa
    from public.biblioteca_regras_circulacao regra
    left join public.biblioteca_tipos_associacao tipo on tipo.id = regra.tipo_associacao_id
    left join public.catalogo_tipos_materiais material on material.id = regra.tipo_material_id
    left join public.catalogo_colecoes colecao on colecao.id = regra.colecao_id
    order by (regra.tipo_associacao_id is not null)::integer
      + (regra.tipo_material_id is not null)::integer
      + (regra.colecao_id is not null)::integer desc,
      tipo.nome nulls last, material.nome nulls last, colecao.nome nulls last;
end;
$$;

create or replace function public.biblioteca_salvar_regra_circulacao(
  p_id uuid, p_tipo_associacao_id uuid, p_tipo_material_id uuid, p_colecao_id uuid,
  p_prazo_dias integer, p_max_renovacoes integer, p_limite_emprestimos_pessoa integer
)
returns uuid language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare v_id uuid;
begin
  if not public.can_access_library_module('biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  if p_tipo_associacao_id is null and p_tipo_material_id is null and p_colecao_id is null then
    raise check_violation using message = 'Selecione ao menos um tipo de associação, material ou coleção.';
  end if;
  if p_prazo_dias not between 1 and 365 or p_max_renovacoes not between 0 and 20
    or p_limite_emprestimos_pessoa not between 0 and 100 then
    raise check_violation using message = 'Prazo, renovações ou limite fora dos valores permitidos.';
  end if;
  if p_tipo_associacao_id is not null and not exists (
    select 1 from public.biblioteca_tipos_associacao where id = p_tipo_associacao_id and ativo
  ) then raise check_violation using message = 'Selecione um tipo de associação ativo.'; end if;
  if p_tipo_material_id is not null and not exists (
    select 1 from public.catalogo_tipos_materiais where id = p_tipo_material_id and ativo
  ) then raise check_violation using message = 'Selecione um tipo de material ativo.'; end if;
  if p_colecao_id is not null and not exists (
    select 1 from public.catalogo_colecoes where id = p_colecao_id and ativo
  ) then raise check_violation using message = 'Selecione uma coleção ativa.'; end if;
  if p_id is null then
    insert into public.biblioteca_regras_circulacao
      (tipo_associacao_id, tipo_material_id, colecao_id, prazo_dias, max_renovacoes,
       limite_emprestimos_pessoa, criado_por, atualizado_por)
    values (p_tipo_associacao_id, p_tipo_material_id, p_colecao_id, p_prazo_dias,
       p_max_renovacoes, p_limite_emprestimos_pessoa, auth.uid(), auth.uid())
    returning id into v_id;
  else
    update public.biblioteca_regras_circulacao
    set tipo_associacao_id = p_tipo_associacao_id, tipo_material_id = p_tipo_material_id,
      colecao_id = p_colecao_id, prazo_dias = p_prazo_dias, max_renovacoes = p_max_renovacoes,
      limite_emprestimos_pessoa = p_limite_emprestimos_pessoa,
      atualizado_por = auth.uid(), atualizado_em = now()
    where id = p_id returning id into v_id;
    if not found then raise no_data_found using message = 'Regra de circulação não encontrada.'; end if;
  end if;
  return v_id;
end;
$$;

create or replace function public.biblioteca_remover_regra_circulacao(p_id uuid)
returns boolean language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if not public.can_access_library_module('biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  delete from public.biblioteca_regras_circulacao where id = p_id;
  return found;
end;
$$;

create or replace function public.biblioteca_validar_limite_emprestimos_pessoa()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare v_limite integer; v_abertos integer;
begin
  perform 1 from public.pessoas where id = new.pessoa_id for update;
  select politica.limite_emprestimos_pessoa into v_limite
  from public.biblioteca_obter_regra_circulacao_privada(new.pessoa_id, new.exemplar_id, new.data_retirada) politica;
  if coalesce(v_limite, 0) = 0 then return new; end if;
  select count(*) into v_abertos from public.emprestimos
  where pessoa_id = new.pessoa_id and status = 'em_aberto';
  if v_abertos >= v_limite then
    raise check_violation using message = 'A pessoa atingiu o limite de empréstimos simultâneos da regra de circulação aplicável.';
  end if;
  return new;
end;
$$;
revoke all on function public.biblioteca_validar_limite_emprestimos_pessoa() from public, anon, authenticated;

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
  v_exige_associacao boolean;
  v_politica record;
  v_prazo_maximo date;
begin
  if not public.can_access_library_module('biblioteca') then raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.'; end if;
  if p_data_retirada is null or p_prazo_devolucao is null or p_prazo_devolucao < p_data_retirada then raise check_violation using message = 'O prazo deve ser igual ou posterior à retirada.'; end if;
  select exige_associacao_ativa into v_exige_associacao from public.biblioteca_configuracoes where id is true;
  select * into v_exemplar from public.exemplares where id = p_exemplar_id for update;
  if not found or not exists (
    select 1 from public.biblioteca_situacoes_exemplares situacao
    where situacao.codigo = v_exemplar.situacao and situacao.ativo and not situacao.impede_emprestimo and not situacao.controlado_circulacao
  ) then raise check_violation using message = 'O exemplar não está disponível para empréstimo.'; end if;
  select * into v_pessoa from public.pessoas where id = p_pessoa_id for update;
  if not found or v_pessoa.status is distinct from 'ativo' then raise check_violation using message = 'A pessoa não está ativa para empréstimo.'; end if;
  if coalesce(v_exige_associacao, false) and not exists (
    select 1 from public.biblioteca_associacoes where pessoa_id = p_pessoa_id and status = 'ativo'
      and (inicio_em is null or inicio_em <= p_data_retirada) and (fim_em is null or fim_em >= p_data_retirada)
  ) then raise check_violation using message = 'É necessária uma associação ativa à Biblioteca.'; end if;
  select * into v_politica from public.biblioteca_obter_regra_circulacao_privada(p_pessoa_id, p_exemplar_id, p_data_retirada);
  v_prazo_maximo := public.library_calculate_due_date(p_data_retirada, v_politica.prazo_dias);
  if p_prazo_devolucao > v_prazo_maximo then
    raise check_violation using message = 'O prazo informado excede a regra de circulação aplicável.';
  end if;
  insert into public.emprestimos (exemplar_id, pessoa_id, data_retirada, prazo_devolucao, status)
  values (p_exemplar_id, p_pessoa_id, p_data_retirada, p_prazo_devolucao, 'em_aberto') returning * into v_emprestimo;
  update public.exemplares set situacao = 'emprestado' where id = p_exemplar_id;
  return v_emprestimo;
end;
$$;
revoke all on function public.library_create_loan(uuid, uuid, date, date) from public, anon;
grant execute on function public.library_create_loan(uuid, uuid, date, date) to authenticated;

create or replace function public.library_renew_loan(
  p_emprestimo_id uuid, p_novo_prazo date, p_observacao text default null
)
returns public.emprestimos language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_emprestimo public.emprestimos%rowtype;
  v_exige_associacao boolean;
  v_politica record;
  v_prazo_maximo date;
begin
  if not public.can_access_library_module('biblioteca') then raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.'; end if;
  select * into v_emprestimo from public.emprestimos where id = p_emprestimo_id for update;
  if not found or v_emprestimo.status is distinct from 'em_aberto' then raise check_violation using message = 'O empréstimo não está aberto.'; end if;
  select exige_associacao_ativa into v_exige_associacao from public.biblioteca_configuracoes where id is true;
  select * into v_politica from public.biblioteca_obter_regra_circulacao_privada(v_emprestimo.pessoa_id, v_emprestimo.exemplar_id, current_date);
  if v_emprestimo.renovacoes >= v_politica.max_renovacoes then raise check_violation using message = 'O limite de renovações da regra aplicável foi atingido.'; end if;
  if p_novo_prazo is null or p_novo_prazo <= v_emprestimo.prazo_devolucao then raise check_violation using message = 'O novo prazo deve ser posterior ao prazo atual.'; end if;
  v_prazo_maximo := public.library_calculate_due_date(current_date, v_politica.prazo_dias);
  if p_novo_prazo > v_prazo_maximo then raise check_violation using message = 'O novo prazo excede a regra de circulação aplicável.'; end if;
  if coalesce(v_exige_associacao, false) and not exists (
    select 1 from public.biblioteca_associacoes where pessoa_id = v_emprestimo.pessoa_id and status = 'ativo'
      and (inicio_em is null or inicio_em <= current_date) and (fim_em is null or fim_em >= current_date)
  ) then raise check_violation using message = 'É necessária uma associação ativa para renovar.'; end if;
  update public.emprestimos set prazo_devolucao = p_novo_prazo,
    renovacoes = renovacoes + 1,
    observacao = case when nullif(trim(p_observacao), '') is null then observacao else trim(p_observacao) end
  where id = p_emprestimo_id returning * into v_emprestimo;
  return v_emprestimo;
end;
$$;
revoke all on function public.library_renew_loan(uuid, date, text) from public, anon;
grant execute on function public.library_renew_loan(uuid, date, text) to authenticated;

revoke all on function public.biblioteca_resolver_regras_circulacao(uuid, uuid, date) from public, anon;
revoke all on function public.biblioteca_listar_regras_circulacao() from public, anon;
revoke all on function public.biblioteca_salvar_regra_circulacao(uuid, uuid, uuid, uuid, integer, integer, integer) from public, anon;
revoke all on function public.biblioteca_remover_regra_circulacao(uuid) from public, anon;
grant execute on function public.biblioteca_resolver_regras_circulacao(uuid, uuid, date) to authenticated;
grant execute on function public.biblioteca_listar_regras_circulacao() to authenticated;
grant execute on function public.biblioteca_salvar_regra_circulacao(uuid, uuid, uuid, uuid, integer, integer, integer) to authenticated;
grant execute on function public.biblioteca_remover_regra_circulacao(uuid) to authenticated;

commit;
