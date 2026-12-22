begin;

create or replace function public.biblioteca_encerrar_associacoes_vencidas()
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_encerradas integer;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise insufficient_privilege using message = 'Encerramento automático reservado ao dispatcher de serviço.';
  end if;

  update public.biblioteca_associacoes
  set status = 'encerrado', atualizado_em = now()
  where status = 'ativo'
    and fim_em < current_date;

  get diagnostics v_encerradas = row_count;
  return v_encerradas;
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
language plpgsql
security definer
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
  if not found or (
    v_associacao.status <> 'ativo'
    and not (v_associacao.status = 'encerrado' and coalesce(v_associacao.fim_em < current_date, false))
  ) then
    raise check_violation using message = 'Somente associação ativa ou vencida pode ser renovada.';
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

revoke all on function public.biblioteca_encerrar_associacoes_vencidas() from public, anon, authenticated;
grant execute on function public.biblioteca_encerrar_associacoes_vencidas() to service_role;
revoke all on function public.biblioteca_renovar_associacao(uuid, date, date, uuid, text) from public, anon;
grant execute on function public.biblioteca_renovar_associacao(uuid, date, date, uuid, text) to authenticated;

comment on function public.biblioteca_encerrar_associacoes_vencidas() is
  'Encerra associações ativas após o dia final inclusivo e registra a mudança pelo trigger de auditoria; executada pelo dispatcher de serviço.';

commit;
