\set ON_ERROR_STOP on
begin;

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
