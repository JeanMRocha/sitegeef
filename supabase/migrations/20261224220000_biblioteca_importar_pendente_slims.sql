begin;

create or replace function public.biblioteca_importar_associacoes(
  p_registros jsonb,
  p_tipo_associacao_id uuid default null,
  p_aplicar boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_item jsonb;
  v_ordinal bigint;
  v_linha integer;
  v_email text;
  v_inicio date;
  v_fim date;
  v_status_associacao text;
  v_pessoa_id uuid;
  v_status_pessoa text;
  v_matches integer;
  v_resultado text;
  v_existing public.biblioteca_associacoes%rowtype;
  v_created_id uuid;
  v_linhas jsonb := '[]'::jsonb;
  v_importadas integer := 0;
  v_importaveis integer := 0;
  v_ja_existentes integer := 0;
  v_com_associacao_ativa integer := 0;
  v_nao_encontradas integer := 0;
  v_ambiguas integer := 0;
  v_inativas integer := 0;
  v_invalidas integer := 0;
  v_emails_vistos text[] := array[]::text[];
  v_emails_duplicados integer := 0;
begin
  if auth.uid() is null or not public.has_system_permission('pode_biblioteca_operar') then
    raise insufficient_privilege using message = 'Permissão de operação da Biblioteca necessária.';
  end if;
  if p_registros is null or jsonb_typeof(p_registros) <> 'array' then
    raise check_violation using message = 'A importação deve conter uma lista de associados.';
  end if;
  if jsonb_array_length(p_registros) not between 1 and 500 then
    raise check_violation using message = 'A importação deve conter de 1 a 500 associados.';
  end if;
  if p_tipo_associacao_id is not null and not exists (
    select 1 from public.biblioteca_tipos_associacao where id = p_tipo_associacao_id and ativo
  ) then
    raise check_violation using message = 'O tipo de associação selecionado está indisponível.';
  end if;
  if p_aplicar then
    perform pg_advisory_xact_lock(hashtextextended('biblioteca_importar_associacoes', 0));
  end if;

  for v_item, v_ordinal in
    select item.value, item.ordinality
    from jsonb_array_elements(p_registros) with ordinality as item(value, ordinality)
  loop
    v_linha := case when coalesce(v_item->>'linha', '') ~ '^[0-9]{1,6}$' then (v_item->>'linha')::integer else v_ordinal::integer + 1 end;
    v_email := lower(btrim(coalesce(v_item->>'email', '')));
    v_resultado := null;
    v_pessoa_id := null;
    v_status_pessoa := null;
    v_matches := 0;
    v_created_id := null;
    v_inicio := null;
    v_fim := null;
    v_status_associacao := coalesce(nullif(btrim(v_item->>'status_associacao'), ''), 'ativo');

    if v_email = '' or length(v_email) > 254 or v_email !~ '^[^[:space:]@,;]+@[^[:space:]@,;]+\.[^[:space:]@,;]+$'
      or v_status_associacao not in ('ativo', 'suspenso') then
      v_resultado := 'entrada_invalida';
    else
      begin
        v_inicio := nullif(btrim(v_item->>'inicio_em'), '')::date;
        v_fim := nullif(btrim(v_item->>'fim_em'), '')::date;
        if v_inicio is null or (v_fim is not null and v_fim < v_inicio) then v_resultado := 'entrada_invalida'; end if;
      exception when others then
        v_resultado := 'entrada_invalida';
      end;
    end if;

    if v_resultado is null and v_email = any(v_emails_vistos) then
      v_resultado := 'email_duplicado_arquivo';
    elsif v_resultado is null then
      v_emails_vistos := array_append(v_emails_vistos, v_email);
    end if;

    if v_resultado is null then
      select count(*)::integer, (array_agg(pessoa.id))[1], (array_agg(pessoa.status::text))[1]
      into v_matches, v_pessoa_id, v_status_pessoa
      from public.pessoas pessoa
      where lower(btrim(coalesce(pessoa.email, ''))) = v_email;
      if v_matches = 0 then v_resultado := 'pessoa_nao_encontrada';
      elsif v_matches > 1 then v_resultado := 'pessoa_ambigua';
      elsif v_status_pessoa <> 'ativo' then v_resultado := 'pessoa_inativa';
      end if;
    end if;

    if v_resultado is null then
      select * into v_existing
      from public.biblioteca_associacoes associacao
      where associacao.pessoa_id = v_pessoa_id
        and associacao.inicio_em = v_inicio
        and associacao.fim_em is not distinct from v_fim
        and associacao.status = v_status_associacao
        and associacao.tipo_associacao_id is not distinct from p_tipo_associacao_id
      limit 1;
      if found then
        v_resultado := 'ja_existente';
      else
        select * into v_existing
        from public.biblioteca_associacoes associacao
        where associacao.pessoa_id = v_pessoa_id and associacao.status = 'ativo'
        limit 1;
        if found then
          v_resultado := 'associacao_ativa';
        elsif p_aplicar then
          insert into public.biblioteca_associacoes (
            pessoa_id, status, inicio_em, fim_em, tipo_associacao_id, criado_por
          ) values (
            v_pessoa_id, v_status_associacao, v_inicio, v_fim, p_tipo_associacao_id, auth.uid()
          ) on conflict (pessoa_id) where status = 'ativo' do nothing
          returning id into v_created_id;
          if v_created_id is null then v_resultado := 'associacao_ativa';
          else v_resultado := 'importada'; end if;
        else
          v_resultado := 'importavel';
        end if;
      end if;
    end if;

    case v_resultado
      when 'importada' then v_importadas := v_importadas + 1;
      when 'importavel' then v_importaveis := v_importaveis + 1;
      when 'ja_existente' then v_ja_existentes := v_ja_existentes + 1;
      when 'associacao_ativa' then v_com_associacao_ativa := v_com_associacao_ativa + 1;
      when 'pessoa_nao_encontrada' then v_nao_encontradas := v_nao_encontradas + 1;
      when 'pessoa_ambigua' then v_ambiguas := v_ambiguas + 1;
      when 'pessoa_inativa' then v_inativas := v_inativas + 1;
      when 'email_duplicado_arquivo' then v_emails_duplicados := v_emails_duplicados + 1;
      else v_invalidas := v_invalidas + 1;
    end case;
    v_linhas := v_linhas || jsonb_build_array(jsonb_build_object(
      'linha', v_linha,
      'resultado', v_resultado,
      'status_associacao', v_status_associacao
    ));
  end loop;

  return jsonb_build_object(
    'total', jsonb_array_length(p_registros),
    'aplicar', p_aplicar,
    'importadas', v_importadas,
    'importaveis', v_importaveis,
    'ja_existentes', v_ja_existentes,
    'com_associacao_ativa', v_com_associacao_ativa,
    'pessoa_nao_encontrada', v_nao_encontradas,
    'pessoa_ambigua', v_ambiguas,
    'pessoa_inativa', v_inativas,
    'email_duplicado_arquivo', v_emails_duplicados,
    'entrada_invalida', v_invalidas,
    'linhas', v_linhas
  );
end;
$$;

revoke all on function public.biblioteca_importar_associacoes(jsonb, uuid, boolean) from public, anon;
grant execute on function public.biblioteca_importar_associacoes(jsonb, uuid, boolean) to authenticated;

comment on function public.biblioteca_importar_associacoes(jsonb, uuid, boolean) is
  'Importa associações por e-mail único sem alterar Pessoas; preserva Pending Membership SLiMS como associação suspensa e ignora duplicidades ou conflitos.';

commit;
