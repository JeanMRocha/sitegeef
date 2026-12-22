\set ON_ERROR_STOP on
begin;

insert into public.catalogo_livros (id, titulo, categoria, ativo)
select gen_random_uuid(), format('QA OPAC paginação %s', lpad(numero::text, 2, '0')), 'QA OPAC', true
from generate_series(1, 27) numero;
insert into public.obras (id, livro_id, titulo, ativo)
select gen_random_uuid(), livro.id, livro.titulo, true
from public.catalogo_livros livro
where livro.titulo like 'QA OPAC paginação %';

set local role anon;
do $$
begin
  if not has_function_privilege('anon', 'public.biblioteca_buscar_catalogo_publico_paginado(text,text,text,text,text,text,text,text,integer,integer)', 'EXECUTE') then
    raise exception 'OPAC anônimo não recebeu acesso à busca pública paginada.';
  end if;
  if not has_function_privilege('authenticated', 'public.biblioteca_buscar_catalogo_publico_paginado(text,text,text,text,text,text,text,text,integer,integer)', 'EXECUTE') then
    raise exception 'Leitor autenticado não recebeu acesso à busca pública paginada.';
  end if;
end;
$$;
reset role;

set local role service_role;
select set_config('request.jwt.claim.role', 'service_role', true);
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
do $$
declare
  v_rows integer;
  v_total bigint;
  v_first_title text;
begin
  select count(*)::integer, max(result.total_count)
  into v_rows, v_total
  from public.biblioteca_buscar_catalogo_publico_paginado(p_titulo => 'QA OPAC paginação', p_pagina => 1, p_por_pagina => 10) result
  where result.obra_id is not null;
  if v_rows <> 10 or v_total <> 27 then
    raise exception 'Primeira página incorreta: % registros de %.', v_rows, v_total;
  end if;

  select count(*)::integer, max(result.total_count)
  into v_rows, v_total
  from public.biblioteca_buscar_catalogo_publico_paginado(p_titulo => 'QA OPAC paginação', p_pagina => 2, p_por_pagina => 10) result
  where result.obra_id is not null;
  if v_rows <> 10 or v_total <> 27 then
    raise exception 'Página intermediária incorreta: % registros de %.', v_rows, v_total;
  end if;

  select count(*)::integer, max(result.total_count)
  into v_rows, v_total
  from public.biblioteca_buscar_catalogo_publico_paginado(p_titulo => 'QA OPAC paginação', p_pagina => 3, p_por_pagina => 10) result
  where result.obra_id is not null;
  if v_rows <> 7 or v_total <> 27 then
    raise exception 'Última página incorreta: % registros de %.', v_rows, v_total;
  end if;

  select livro.titulo into v_first_title
  from public.biblioteca_buscar_catalogo_publico_paginado(p_titulo => 'QA OPAC paginação', p_pagina => 0, p_por_pagina => 10) result
  join public.obras obra on obra.id = result.obra_id
  join public.catalogo_livros livro on livro.id = obra.livro_id
  order by lower(livro.titulo), obra.id
  limit 1;
  if v_first_title <> 'QA OPAC paginação 01' then
    raise exception 'A ordenação estável ou o limite mínimo da página falhou.';
  end if;

  select count(*)::integer, max(result.total_count)
  into v_rows, v_total
  from public.biblioteca_buscar_catalogo_publico_paginado(p_titulo => 'QA OPAC paginação', p_pagina => 99, p_por_pagina => 10) result;
  if v_rows <> 1 or v_total <> 27 then
    raise exception 'Página fora do intervalo não retornou o total necessário para correção.';
  end if;

  select max(result.total_count) into v_total
  from public.biblioteca_buscar_catalogo_publico_paginado(p_autor => 'Autoria inexistente QA', p_pagina => 1, p_por_pagina => 10) result;
  if v_total <> 0 then
    raise exception 'Filtro combinado sem correspondências retornou total incorreto.';
  end if;
end;
$$;
reset role;

rollback;
\echo 'OPAC: contagem total, páginas estáveis, último bloco, filtro e página fora do intervalo aprovados.'
