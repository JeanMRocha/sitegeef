\set ON_ERROR_STOP on
begin;

do $$
declare
  v_work_id uuid := '11111111-2222-4333-8444-555555555555';
  v_catalog_id uuid;
  v_alias bigint;
begin
  insert into public.catalogo_livros (titulo, autor, ativo)
  values ('QA índice SLiMS P2P ' || gen_random_uuid()::text, 'Equipe QA', true)
  returning id into v_catalog_id;
  insert into public.obras (id, livro_id, titulo, ativo)
  values (v_work_id, v_catalog_id, 'QA índice SLiMS P2P', true);
  select obra.slims_p2p_id into v_alias from public.obras obra where obra.id = v_work_id;
  if v_alias <> 3646824303809464 then
    raise exception 'O alias P2P gerado no banco difere do alias numérico esperado: %.', v_alias;
  end if;
  if to_regclass('public.obras_slims_p2p_id_idx') is null then
    raise exception 'O alias P2P não possui índice para consulta direta.';
  end if;
end;
$$;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","app_metadata":{"pode_biblioteca":true}}', true);
insert into public.biblioteca_servidores_p2p (nome, url_base)
values ('Fonte P2P RLS QA', 'https://p2p-rls-qa.example.org')
returning id \gset

do $$
begin
  if not exists (select 1 from public.biblioteca_servidores_p2p where nome = 'Fonte P2P RLS QA') then
    raise exception 'usuário com acesso à Biblioteca não conseguiu ler sua fonte P2P';
  end if;
end;
$$;

select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","app_metadata":{"pode_livraria":true}}', true);
do $$
begin
  if exists (select 1 from public.biblioteca_servidores_p2p where nome = 'Fonte P2P RLS QA') then
    raise exception 'usuário da Livraria leu uma fonte P2P da Biblioteca';
  end if;
  begin
    insert into public.biblioteca_servidores_p2p (nome, url_base)
    values ('Fonte P2P negada', 'https://p2p-negada.example.org');
    raise exception 'usuário da Livraria cadastrou fonte P2P';
  exception when insufficient_privilege then
    null;
  end;
end;
$$;

rollback;
