begin;

create table public.biblioteca_associacao_eventos (
  id uuid primary key default gen_random_uuid(),
  associacao_id uuid not null references public.biblioteca_associacoes(id) on delete restrict,
  ator_id uuid references auth.users(id) on delete set null,
  acao text not null check (acao in ('historico_importado', 'criada', 'status_alterado', 'tipo_alterado', 'vigencia_alterada', 'dados_alterados')),
  campos_alterados text[] not null default '{}',
  ocorrido_em timestamptz not null default now()
);

create index biblioteca_associacao_eventos_historico_idx
  on public.biblioteca_associacao_eventos (associacao_id, ocorrido_em, id);

alter table public.biblioteca_associacao_eventos enable row level security;
revoke all on public.biblioteca_associacao_eventos from anon, authenticated;

insert into public.biblioteca_associacao_eventos (
  associacao_id, ator_id, acao, campos_alterados, ocorrido_em
)
select associacao.id, associacao.criado_por, 'historico_importado',
  array['status', 'inicio_em', 'fim_em', 'tipo_associacao_id'], associacao.criado_em
from public.biblioteca_associacoes associacao;

create or replace function public.biblioteca_auditar_associacao()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_campos text[] := '{}';
  v_acao text;
begin
  if tg_op = 'INSERT' then
    insert into public.biblioteca_associacao_eventos (associacao_id, ator_id, acao, campos_alterados)
    values (new.id, auth.uid(), 'criada', array['status', 'inicio_em', 'fim_em', 'tipo_associacao_id']);
    return new;
  end if;

  if old.status is distinct from new.status then v_campos := array_append(v_campos, 'status'); end if;
  if old.tipo_associacao_id is distinct from new.tipo_associacao_id then v_campos := array_append(v_campos, 'tipo_associacao_id'); end if;
  if old.inicio_em is distinct from new.inicio_em then v_campos := array_append(v_campos, 'inicio_em'); end if;
  if old.fim_em is distinct from new.fim_em then v_campos := array_append(v_campos, 'fim_em'); end if;
  if old.observacoes is distinct from new.observacoes then v_campos := array_append(v_campos, 'observacoes'); end if;

  if cardinality(v_campos) = 0 then return new; end if;
  if 'status' = any(v_campos) then
    v_acao := 'status_alterado';
  elsif 'tipo_associacao_id' = any(v_campos) then
    v_acao := 'tipo_alterado';
  elsif 'inicio_em' = any(v_campos) or 'fim_em' = any(v_campos) then
    v_acao := 'vigencia_alterada';
  else
    v_acao := 'dados_alterados';
  end if;

  insert into public.biblioteca_associacao_eventos (associacao_id, ator_id, acao, campos_alterados)
  values (new.id, auth.uid(), v_acao, v_campos);
  return new;
end;
$$;

create trigger biblioteca_associacoes_auditoria_insert_update
after insert or update on public.biblioteca_associacoes
for each row execute function public.biblioteca_auditar_associacao();

create or replace function public.biblioteca_impedir_exclusao_associacao()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  raise check_violation using message = 'Associações da Biblioteca não podem ser excluídas; encerre a vigência para preservar o histórico.';
end;
$$;

create trigger biblioteca_associacoes_impedir_exclusao
before delete on public.biblioteca_associacoes
for each row execute function public.biblioteca_impedir_exclusao_associacao();

create or replace function public.biblioteca_listar_historico_associacao(p_associacao_id uuid)
returns table (
  id uuid,
  associacao_id uuid,
  acao text,
  campos_alterados text[],
  ator_nome text,
  pessoa_nome text,
  ocorrido_em timestamptz
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if not public.can_access_library_module('biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  return query
    select evento.id, evento.associacao_id, evento.acao, evento.campos_alterados,
      coalesce(nullif(btrim(operador.nome), ''), 'Usuário do sistema'), pessoa.nome, evento.ocorrido_em
    from public.biblioteca_associacao_eventos evento
    join public.biblioteca_associacoes associacao on associacao.id = evento.associacao_id
    join public.pessoas pessoa on pessoa.id = associacao.pessoa_id
    left join public.usuarios_sistema usuario on usuario.id = evento.ator_id
    left join public.pessoas operador on operador.id = usuario.pessoa_id
    where evento.associacao_id = p_associacao_id
    order by evento.ocorrido_em, evento.id;
end;
$$;

revoke all on function public.biblioteca_auditar_associacao() from public, anon, authenticated;
revoke all on function public.biblioteca_impedir_exclusao_associacao() from public, anon, authenticated;
revoke all on function public.biblioteca_listar_historico_associacao(uuid) from public, anon;
grant execute on function public.biblioteca_listar_historico_associacao(uuid) to authenticated;

commit;
