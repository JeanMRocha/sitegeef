begin;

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
  v_novo_id uuid;
begin
  if not public.can_access_library_module('biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;

  select * into v_associacao
  from public.biblioteca_associacoes
  where id = p_id
  for update;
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
  if p_fim_em is not null and p_fim_em < v_inicio then
    raise check_violation using message = 'O fim previsto deve ser igual ou posterior ao início.';
  end if;
  if not exists (select 1 from public.pessoas where id = v_associacao.pessoa_id and status = 'ativo') then
    raise check_violation using message = 'A pessoa precisa estar ativa no cadastro GEEF.';
  end if;
  if p_tipo_associacao_id is not null and not exists (
    select 1 from public.biblioteca_tipos_associacao where id = p_tipo_associacao_id and ativo
  ) then
    raise check_violation using message = 'O tipo de associação está indisponível.';
  end if;

  update public.biblioteca_associacoes
  set status = 'encerrado',
      fim_em = coalesce(fim_em, v_inicio - 1),
      atualizado_em = now()
  where id = v_associacao.id;

  insert into public.biblioteca_associacoes (
    pessoa_id, status, inicio_em, fim_em, observacoes, tipo_associacao_id, criado_por
  ) values (
    v_associacao.pessoa_id, 'ativo', v_inicio, p_fim_em,
    nullif(btrim(p_observacoes), ''), p_tipo_associacao_id, auth.uid()
  ) returning id into v_novo_id;

  return v_novo_id;
end;
$$;

revoke all on function public.biblioteca_renovar_associacao(uuid, date, date, uuid, text) from public, anon;
grant execute on function public.biblioteca_renovar_associacao(uuid, date, date, uuid, text) to authenticated;

commit;
