\set ON_ERROR_STOP on
begin;

select id::text as biblioteca_user_id
from auth.users
where email = 'fixture-biblioteca@geef.local'
\gset

insert into public.biblioteca_relatorios_salvos (criado_por, nome, filtros)
values (:'biblioteca_user_id'::uuid, 'QA seriados', '{"datasets":["seriados"]}'::jsonb);

do $$
declare
  v_user_id uuid;
begin
  select id into v_user_id from auth.users where email = 'fixture-biblioteca@geef.local';
  begin
    insert into public.biblioteca_relatorios_salvos (criado_por, nome, filtros)
    values (v_user_id, 'QA invalido', '{"datasets":["desconhecido"]}'::jsonb);
    raise exception 'definição salvou dataset de relatório inválido';
  exception when check_violation then
    null;
  end;
end;
$$;

rollback;
