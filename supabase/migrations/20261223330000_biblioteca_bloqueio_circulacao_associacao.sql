begin;

alter table public.biblioteca_associacoes
  add column circulacao_bloqueada boolean not null default false;

alter table public.biblioteca_associacao_eventos
  drop constraint if exists biblioteca_associacao_eventos_acao_check;
alter table public.biblioteca_associacao_eventos
  add constraint biblioteca_associacao_eventos_acao_check
  check (acao in (
    'historico_importado', 'estado_base', 'criada', 'status_alterado',
    'tipo_alterado', 'vigencia_alterada', 'dados_alterados', 'circulacao_alterada'
  ));
alter table public.biblioteca_associacao_eventos
  add column circulacao_bloqueada_anterior boolean,
  add column circulacao_bloqueada_nova boolean;

create or replace function public.biblioteca_auditar_associacao()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_campos text[] := '{}';
  v_acao text;
begin
  if tg_op = 'INSERT' then
    insert into public.biblioteca_associacao_eventos (
      associacao_id, ator_id, acao, campos_alterados,
      status_novo, inicio_novo, fim_novo,
      circulacao_bloqueada_nova
    ) values (
      new.id, auth.uid(), 'criada',
      array['status', 'inicio_em', 'fim_em', 'tipo_associacao_id', 'circulacao_bloqueada'],
      new.status, new.inicio_em, new.fim_em,
      new.circulacao_bloqueada
    );
    return new;
  end if;

  if old.status is distinct from new.status then v_campos := array_append(v_campos, 'status'); end if;
  if old.tipo_associacao_id is distinct from new.tipo_associacao_id then v_campos := array_append(v_campos, 'tipo_associacao_id'); end if;
  if old.inicio_em is distinct from new.inicio_em then v_campos := array_append(v_campos, 'inicio_em'); end if;
  if old.fim_em is distinct from new.fim_em then v_campos := array_append(v_campos, 'fim_em'); end if;
  if old.observacoes is distinct from new.observacoes then v_campos := array_append(v_campos, 'observacoes'); end if;
  if old.circulacao_bloqueada is distinct from new.circulacao_bloqueada then
    v_campos := array_append(v_campos, 'circulacao_bloqueada');
  end if;

  if cardinality(v_campos) = 0 then return new; end if;
  if 'circulacao_bloqueada' = any(v_campos) and cardinality(v_campos) = 1 then
    v_acao := 'circulacao_alterada';
  elsif 'status' = any(v_campos) then
    v_acao := 'status_alterado';
  elsif 'tipo_associacao_id' = any(v_campos) then
    v_acao := 'tipo_alterado';
  elsif 'inicio_em' = any(v_campos) or 'fim_em' = any(v_campos) then
    v_acao := 'vigencia_alterada';
  else
    v_acao := 'dados_alterados';
  end if;

  insert into public.biblioteca_associacao_eventos (
    associacao_id, ator_id, acao, campos_alterados,
    status_anterior, status_novo, inicio_anterior, inicio_novo,
    fim_anterior, fim_novo,
    circulacao_bloqueada_anterior, circulacao_bloqueada_nova
  ) values (
    new.id, auth.uid(), v_acao, v_campos,
    old.status, new.status, old.inicio_em, new.inicio_em,
    old.fim_em, new.fim_em,
    old.circulacao_bloqueada, new.circulacao_bloqueada
  );
  return new;
end;
$$;
revoke all on function public.biblioteca_auditar_associacao() from public, anon, authenticated;

create or replace function public.biblioteca_listar_bloqueios_circulacao(p_busca text default null)
returns table (id uuid, circulacao_bloqueada boolean)
language plpgsql stable security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if not public.can_access_library_module('biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  return query
    select associacao.id, associacao.circulacao_bloqueada
    from public.biblioteca_associacoes associacao
    join public.pessoas pessoa on pessoa.id = associacao.pessoa_id
    where nullif(trim(p_busca), '') is null
      or pessoa.nome ilike '%' || trim(p_busca) || '%'
      or associacao.codigo_cartao ilike '%' || trim(p_busca) || '%'
    order by (associacao.status = 'ativo') desc, pessoa.nome, associacao.inicio_em desc;
end;
$$;
revoke all on function public.biblioteca_listar_bloqueios_circulacao(text) from public, anon;
grant execute on function public.biblioteca_listar_bloqueios_circulacao(text) to authenticated;

create or replace function public.biblioteca_definir_bloqueio_circulacao(p_id uuid, p_bloqueada boolean)
returns boolean language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_associacao public.biblioteca_associacoes%rowtype;
begin
  if not public.can_access_library_module('biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  if p_bloqueada is null then
    raise check_violation using message = 'Informe se a circulação será bloqueada.';
  end if;
  select * into v_associacao
  from public.biblioteca_associacoes
  where id = p_id
  for update;
  if not found then return false; end if;
  if p_bloqueada and (
    v_associacao.status <> 'ativo'
    or v_associacao.inicio_em > current_date
    or (v_associacao.fim_em is not null and v_associacao.fim_em < current_date)
  ) then
    raise check_violation using message = 'O bloqueio de circulação exige uma associação vigente.';
  end if;
  update public.biblioteca_associacoes
  set circulacao_bloqueada = p_bloqueada, atualizado_em = now()
  where id = p_id;
  return true;
end;
$$;
revoke all on function public.biblioteca_definir_bloqueio_circulacao(uuid, boolean) from public, anon;
grant execute on function public.biblioteca_definir_bloqueio_circulacao(uuid, boolean) to authenticated;

create or replace function public.biblioteca_impedir_circulacao_bloqueada()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public
as $$
declare
  v_pessoa_id uuid;
  v_data date;
  v_bloqueada boolean;
begin
  if tg_table_name = 'emprestimos' then
    v_pessoa_id := new.pessoa_id;
    v_data := current_date;
  else
    v_pessoa_id := new.pessoa_id;
    v_data := current_date;
  end if;

  select associacao.circulacao_bloqueada into v_bloqueada
  from public.biblioteca_associacoes associacao
  where associacao.pessoa_id = v_pessoa_id
    and associacao.status = 'ativo'
    and associacao.inicio_em <= v_data
    and (associacao.fim_em is null or associacao.fim_em >= v_data)
  order by associacao.inicio_em desc, associacao.criado_em desc
  limit 1
  for update;
  if found and v_bloqueada then
    raise check_violation using message = 'A circulação está bloqueada para esta associação da Biblioteca.';
  end if;
  return new;
end;
$$;
revoke all on function public.biblioteca_impedir_circulacao_bloqueada() from public, anon, authenticated;

create trigger biblioteca_impedir_emprestimo_associacao_bloqueada
before insert on public.emprestimos
for each row execute function public.biblioteca_impedir_circulacao_bloqueada();
create trigger biblioteca_impedir_renovacao_associacao_bloqueada
before update of prazo_devolucao on public.emprestimos
for each row execute function public.biblioteca_impedir_circulacao_bloqueada();
create trigger biblioteca_impedir_reserva_associacao_bloqueada
before insert on public.reservas
for each row execute function public.biblioteca_impedir_circulacao_bloqueada();
create trigger biblioteca_impedir_confirmacao_reserva_associacao_bloqueada
before update of status on public.reservas
for each row
when (new.status in ('aguardando', 'confirmado'))
execute function public.biblioteca_impedir_circulacao_bloqueada();

commit;
