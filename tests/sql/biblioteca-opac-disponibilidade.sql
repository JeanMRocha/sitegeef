\set ON_ERROR_STOP on
begin;

with livros as (
  insert into public.catalogo_livros (id, titulo, categoria, ativo)
  values
    (gen_random_uuid(), 'QA OPAC disponibilidade A disponível', 'QA OPAC', true),
    (gen_random_uuid(), 'QA OPAC disponibilidade B emprestado', 'QA OPAC', true),
    (gen_random_uuid(), 'QA OPAC disponibilidade C inativo', 'QA OPAC', true),
    (gen_random_uuid(), 'QA OPAC disponibilidade D sem exemplar', 'QA OPAC', true)
  returning id, titulo
), obras_inseridas as (
  insert into public.obras (id, livro_id, titulo, ativo)
  select gen_random_uuid(), id, titulo, true from livros
  returning id, livro_id, titulo
)
select 1;

insert into public.biblioteca_situacoes_exemplares
  (codigo, nome, impede_emprestimo, ativo)
values ('qa_opac_indisponivel', 'QA indisponível inativo', false, false)
on conflict (codigo) do update set ativo = false, impede_emprestimo = false;

insert into public.exemplares (obra_id, codigo, situacao)
select obra.id, 'QA-OPAC-DISP-' || obra.titulo,
  case
    when obra.titulo like '%A disponível' then 'disponivel'
    when obra.titulo like '%B emprestado' then 'emprestado'
    else 'qa_opac_indisponivel'
  end
from public.obras obra
where obra.titulo like 'QA OPAC disponibilidade %'
  and obra.titulo <> 'QA OPAC disponibilidade D sem exemplar';

do $$
declare
  v_total bigint;
  v_rows integer;
  v_disponivel uuid;
  v_nao_disponivel uuid;
begin
  select obra.id into v_disponivel from public.obras obra where obra.titulo = 'QA OPAC disponibilidade A disponível';
  select obra.id into v_nao_disponivel from public.obras obra where obra.titulo = 'QA OPAC disponibilidade B emprestado';

  if not has_function_privilege('anon', 'public.biblioteca_buscar_catalogo_publico_paginado_com_disponibilidade(text,text,text,text,text,text,text,text,integer,integer,boolean)', 'EXECUTE') then
    raise exception 'O catálogo de disponibilidade não está acessível ao perfil público.';
  end if;
  if has_table_privilege('anon', 'public.exemplares', 'SELECT') then
    raise exception 'O acesso público direto à tabela de exemplares deveria estar revogado.';
  end if;

  select count(*)::integer, max(resultado.total_count)
  into v_rows, v_total
  from public.biblioteca_buscar_catalogo_publico_paginado_com_disponibilidade(
    p_titulo => 'QA OPAC disponibilidade', p_pagina => 1, p_por_pagina => 24,
    p_somente_disponiveis => true
  ) resultado
  where resultado.obra_id is not null;
  if v_rows <> 1 or v_total <> 1 then
    raise exception 'O filtro de disponibilidade incluiu % obras de % no total esperado 1.', v_rows, v_total;
  end if;
  if not exists (
    select 1 from public.biblioteca_buscar_catalogo_publico_paginado_com_disponibilidade(
      p_titulo => 'QA OPAC disponibilidade', p_pagina => 1, p_por_pagina => 24,
      p_somente_disponiveis => true
    ) resultado where resultado.obra_id = v_disponivel
  ) then
    raise exception 'O filtro não incluiu obra com exemplar liberado.';
  end if;
  if exists (
    select 1 from public.biblioteca_buscar_catalogo_publico_paginado_com_disponibilidade(
      p_titulo => 'QA OPAC disponibilidade', p_pagina => 1, p_por_pagina => 24,
      p_somente_disponiveis => true
    ) resultado where resultado.obra_id = v_nao_disponivel
  ) then
    raise exception 'O filtro incluiu obra com exemplar emprestado.';
  end if;

  select max(resultado.total_count) into v_total
  from public.biblioteca_buscar_catalogo_publico_paginado_com_disponibilidade(
    p_titulo => 'QA OPAC disponibilidade', p_pagina => 1, p_por_pagina => 24,
    p_somente_disponiveis => false
  ) resultado;
  if v_total <> 4 then
    raise exception 'A busca sem o filtro deveria manter as quatro obras ativas; recebeu %.', v_total;
  end if;
end;
$$;

set local role anon;
do $$
declare
  v_rows integer;
begin
  select count(*)::integer into v_rows
  from public.biblioteca_buscar_catalogo_publico_paginado_com_disponibilidade(
    p_titulo => 'QA OPAC disponibilidade', p_pagina => 1, p_por_pagina => 24,
    p_somente_disponiveis => true
  ) resultado
  where resultado.obra_id is not null;
  if v_rows <> 1 then
    raise exception 'A chamada anônima da RPC de disponibilidade retornou % obras.', v_rows;
  end if;
end;
$$;
reset role;

rollback;
\echo 'OPAC: filtro de disponibilidade considera situação ativa/liberada, totaliza obras elegíveis e permanece acessível ao perfil público.'
