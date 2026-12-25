begin;

-- 1) Ampliar palestrantes com origem (casa/externo), currículo e temas principais
alter table public.palestrantes
  add column if not exists origem_tipo text not null default 'externo'
    check (origem_tipo in ('casa', 'externo')),
  add column if not exists curriculo text
    check (curriculo is null or char_length(curriculo) <= 4000),
  add column if not exists temas_principais text
    check (temas_principais is null or char_length(temas_principais) <= 1000);

update public.palestrantes
  set origem_tipo = 'casa'
  where pessoa_id is not null and origem_tipo = 'externo';

-- 2) Ficha de Reunião Pública / Evento (memória histórica da casa + 6 funções da escala)
create table if not exists public.fichas_reuniao_publica (
  id uuid primary key default gen_random_uuid(),
  reuniao_id uuid references public.reunioes(id) on delete set null,
  data_reuniao date not null,
  tipo_evento text not null default 'reuniao_publica'
    check (tipo_evento in ('reuniao_publica', 'evento_especial', 'estudo_aberto', 'comemoracao')),
  palestrante_id uuid references public.palestrantes(id) on delete set null,
  orador_nome text not null check (char_length(btrim(orador_nome)) between 2 and 160),
  orador_origem_tipo text not null default 'externo'
    check (orador_origem_tipo in ('casa', 'externo')),
  orador_instituicao text,
  orador_cidade text,
  tema text not null check (char_length(btrim(tema)) between 2 and 300),
  resumo text check (resumo is null or char_length(resumo) <= 4000),
  youtube_url text check (youtube_url is null or char_length(btrim(youtube_url)) <= 500),
  num_participantes integer not null default 0 check (num_participantes >= 0),
  num_passes integer not null default 0 check (num_passes >= 0),
  num_criancas integer not null default 0 check (num_criancas >= 0),
  recepcao_nome text,
  dirigente_nome text,
  apoio_nome text,
  paginista_nome text,
  prece_inicial_nome text,
  prece_final_nome text,
  funcoes_detalhes jsonb not null default '[]'::jsonb,
  observacoes text check (observacoes is null or char_length(observacoes) <= 2000),
  registrado_por uuid references auth.users(id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create index if not exists fichas_reuniao_publica_data_idx
  on public.fichas_reuniao_publica (data_reuniao desc);
create index if not exists fichas_reuniao_publica_palestrante_idx
  on public.fichas_reuniao_publica (palestrante_id, data_reuniao desc);

alter table public.fichas_reuniao_publica enable row level security;
revoke all on public.fichas_reuniao_publica from anon, authenticated;
grant select on public.fichas_reuniao_publica to authenticated;

drop policy if exists fichas_reuniao_publica_select on public.fichas_reuniao_publica;
create policy fichas_reuniao_publica_select
  on public.fichas_reuniao_publica for select to authenticated
  using (
    public.has_system_permission('pode_escalas')
    or public.has_system_permission('pode_pessoas')
    or public.has_system_permission('pode_gerenciar_tarefas')
  );

create or replace function public.reuniao_salvar_ficha(
  p_data_reuniao date,
  p_tema text,
  p_tipo_evento text default 'reuniao_publica',
  p_palestrante_id uuid default null,
  p_orador_nome text default null,
  p_orador_origem_tipo text default 'externo',
  p_orador_instituicao text default null,
  p_orador_cidade text default null,
  p_resumo text default null,
  p_youtube_url text default null,
  p_num_participantes integer default 0,
  p_num_passes integer default 0,
  p_num_criancas integer default 0,
  p_recepcao_nome text default null,
  p_dirigente_nome text default null,
  p_apoio_nome text default null,
  p_paginista_nome text default null,
  p_prece_inicial_nome text default null,
  p_prece_final_nome text default null,
  p_observacoes text default null,
  p_reuniao_id uuid default null,
  p_ficha_id uuid default null
)
returns public.fichas_reuniao_publica
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_palestrante public.palestrantes%rowtype;
  v_orador_nome text;
  v_origem_tipo text;
  v_instituicao text;
  v_cidade text;
  v_row public.fichas_reuniao_publica%rowtype;
begin
  if auth.uid() is null or not public.has_system_permission('pode_escalas') then
    raise insufficient_privilege using message = 'Permissão de escalas/reunião pública necessária para registrar fichas.';
  end if;
  if p_data_reuniao is null then
    raise check_violation using message = 'Informe a data da reunião.';
  end if;
  if nullif(btrim(p_tema), '') is null or char_length(btrim(p_tema)) < 2 then
    raise check_violation using message = 'Informe o tema da palestra ou evento.';
  end if;
  if p_tipo_evento not in ('reuniao_publica', 'evento_especial', 'estudo_aberto', 'comemoracao') then
    raise check_violation using message = 'Tipo de evento inválido.';
  end if;
  if coalesce(p_num_participantes, 0) < 0 or coalesce(p_num_passes, 0) < 0 or coalesce(p_num_criancas, 0) < 0 then
    raise check_violation using message = 'Os contadores não podem ser negativos.';
  end if;

  v_orador_nome := nullif(btrim(p_orador_nome), '');
  v_origem_tipo := coalesce(nullif(btrim(p_orador_origem_tipo), ''), 'externo');
  v_instituicao := nullif(btrim(p_orador_instituicao), '');
  v_cidade := nullif(btrim(p_orador_cidade), '');

  if p_palestrante_id is not null then
    select * into v_palestrante from public.palestrantes where id = p_palestrante_id;
    if not found then
      raise check_violation using message = 'Palestrante selecionado não encontrado.';
    end if;
    v_orador_nome := coalesce(v_orador_nome, v_palestrante.nome);
    v_origem_tipo := case
      when nullif(btrim(p_orador_nome), '') is null then v_palestrante.origem_tipo
      else v_origem_tipo
    end;
    v_instituicao := coalesce(v_instituicao, v_palestrante.instituicao);
    v_cidade := coalesce(v_cidade, v_palestrante.cidade);
  end if;

  if v_orador_nome is null then
    raise check_violation using message = 'Informe o nome do orador ou selecione um palestrante cadastrado.';
  end if;
  if v_origem_tipo not in ('casa', 'externo') then
    raise check_violation using message = 'Origem do orador inválida.';
  end if;

  if p_ficha_id is not null then
    update public.fichas_reuniao_publica
      set reuniao_id = p_reuniao_id,
          data_reuniao = p_data_reuniao,
          tipo_evento = p_tipo_evento,
          palestrante_id = p_palestrante_id,
          orador_nome = v_orador_nome,
          orador_origem_tipo = v_origem_tipo,
          orador_instituicao = v_instituicao,
          orador_cidade = v_cidade,
          tema = btrim(p_tema),
          resumo = nullif(btrim(p_resumo), ''),
          youtube_url = nullif(btrim(p_youtube_url), ''),
          num_participantes = coalesce(p_num_participantes, 0),
          num_passes = coalesce(p_num_passes, 0),
          num_criancas = coalesce(p_num_criancas, 0),
          recepcao_nome = nullif(btrim(p_recepcao_nome), ''),
          dirigente_nome = nullif(btrim(p_dirigente_nome), ''),
          apoio_nome = nullif(btrim(p_apoio_nome), ''),
          paginista_nome = nullif(btrim(p_paginista_nome), ''),
          prece_inicial_nome = nullif(btrim(p_prece_inicial_nome), ''),
          prece_final_nome = nullif(btrim(p_prece_final_nome), ''),
          observacoes = nullif(btrim(p_observacoes), ''),
          atualizado_em = now()
      where id = p_ficha_id
      returning * into v_row;
    if not found then
      raise check_violation using message = 'Ficha de reunião não encontrada.';
    end if;
  else
    insert into public.fichas_reuniao_publica (
      reuniao_id, data_reuniao, tipo_evento, palestrante_id,
      orador_nome, orador_origem_tipo, orador_instituicao, orador_cidade,
      tema, resumo, youtube_url, num_participantes, num_passes, num_criancas,
      recepcao_nome, dirigente_nome, apoio_nome, paginista_nome,
      prece_inicial_nome, prece_final_nome, observacoes, registrado_por
    ) values (
      p_reuniao_id, p_data_reuniao, p_tipo_evento, p_palestrante_id,
      v_orador_nome, v_origem_tipo, v_instituicao, v_cidade,
      btrim(p_tema), nullif(btrim(p_resumo), ''), nullif(btrim(p_youtube_url), ''),
      coalesce(p_num_participantes, 0), coalesce(p_num_passes, 0), coalesce(p_num_criancas, 0),
      nullif(btrim(p_recepcao_nome), ''), nullif(btrim(p_dirigente_nome), ''),
      nullif(btrim(p_apoio_nome), ''), nullif(btrim(p_paginista_nome), ''),
      nullif(btrim(p_prece_inicial_nome), ''), nullif(btrim(p_prece_final_nome), ''),
      nullif(btrim(p_observacoes), ''), auth.uid()
    ) returning * into v_row;
  end if;

  return v_row;
end;
$$;

revoke all on function public.reuniao_salvar_ficha(
  date, text, text, uuid, text, text, text, text, text, text,
  integer, integer, integer, text, text, text, text, text, text, text, uuid, uuid
) from public, anon;
grant execute on function public.reuniao_salvar_ficha(
  date, text, text, uuid, text, text, text, text, text, text,
  integer, integer, integer, text, text, text, text, text, text, text, uuid, uuid
) to authenticated;

commit;
