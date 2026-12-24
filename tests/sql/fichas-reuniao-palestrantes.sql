\set ON_ERROR_STOP on
begin;

select id::text as presidente_user_id from auth.users where email = 'qa-presidente@geef.local' \gset
select id::text as tesoureiro_user_id from auth.users where email = 'qa-tesoureiro@geef.local' \gset
select id::text as tarefeiro_user_id from auth.users where email = 'qa-tarefeiro@geef.local' \gset

-- Cadastro sintético de palestrante externo com currículo
insert into public.palestrantes (nome, origem_tipo, instituicao, cidade, temas_principais, curriculo, ativo)
values (
  'Palestrante Externo QA',
  'externo',
  'Centro Espírita Parceiro QA',
  'Cordeiro-RJ',
  'Evangelho no Lar, Esperança',
  'Expositor convidado sintético para validação de histórico.',
  true
)
returning id::text as qa_palestrante_id \gset

-- 1) Presidente salva ficha de reunião vinculada ao palestrante (puxando dados automaticamente)
set local role authenticated;
select set_config('request.jwt.claim.sub', :'presidente_user_id', true);

select ((public.reuniao_salvar_ficha(
  p_data_reuniao => '2026-11-05'::date,
  p_tema => 'Caridade e Acolhimento QA',
  p_tipo_evento => 'reuniao_publica',
  p_palestrante_id => :'qa_palestrante_id'::uuid,
  p_num_participantes => 42,
  p_num_passes => 35,
  p_num_criancas => 8,
  p_recepcao_nome => 'Vanessa QA',
  p_dirigente_nome => 'Alvina QA',
  p_apoio_nome => 'Maysa QA',
  p_paginista_nome => 'Manuela QA',
  p_prece_inicial_nome => 'Selma QA',
  p_prece_final_nome => 'Edevaldo QA',
  p_observacoes => 'Ficha sintética baseada na escala mensal.'
)).id)::text as qa_ficha_id \gset
reset role;

select set_config('qa.ficha_id', :'qa_ficha_id', true);
select set_config('qa.palestrante_id', :'qa_palestrante_id', true);

do $$
declare v_row public.fichas_reuniao_publica%rowtype;
begin
  select * into v_row from public.fichas_reuniao_publica where id = current_setting('qa.ficha_id')::uuid;
  if v_row.orador_nome <> 'Palestrante Externo QA'
    or v_row.orador_origem_tipo <> 'externo'
    or v_row.orador_cidade <> 'Cordeiro-RJ'
    or v_row.num_participantes <> 42
    or v_row.recepcao_nome <> 'Vanessa QA'
    or v_row.prece_final_nome <> 'Edevaldo QA' then
    raise exception 'Dados automáticos ou funções da ficha não foram gravados corretamente';
  end if;
end;
$$;

-- 2) Tarefeiro, Tesoureiro e anon são bloqueados
set local role authenticated;
select set_config('request.jwt.claim.sub', :'tarefeiro_user_id', true);
do $$
declare v_rows integer; v_denied boolean := false;
begin
  select count(*) into v_rows from public.fichas_reuniao_publica;
  if v_rows <> 0 then raise exception 'Tarefeiro conseguiu ler fichas_reuniao_publica'; end if;
  begin
    perform public.reuniao_salvar_ficha('2026-11-12'::date, 'Indevida', 'reuniao_publica', null, 'X');
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'Tarefeiro conseguiu salvar ficha de reunião'; end if;
end;
$$;
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', :'tesoureiro_user_id', true);
do $$
declare v_rows integer;
begin
  select count(*) into v_rows from public.fichas_reuniao_publica;
  if v_rows <> 0 then raise exception 'Tesoureiro conseguiu ler fichas_reuniao_publica'; end if;
end;
$$;
reset role;

set local role anon;
do $$
declare v_denied boolean := false;
begin
  begin
    perform public.reuniao_salvar_ficha('2026-11-12'::date, 'Indevida Anon', 'reuniao_publica', null, 'X');
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'anon executou reuniao_salvar_ficha'; end if;
end;
$$;
reset role;

rollback;
\echo 'Currículo de palestrantes, fichas históricas de reunião com 6 funções e RBAC/RLS validados.'
