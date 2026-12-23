\set ON_ERROR_STOP on
begin;

select id::text as biblioteca_user_id
from auth.users
where email = 'fixture-biblioteca@geef.local'
\gset
select id::text as admin_user_id
from auth.users
where email = 'fixture-admin@geef.local'
\gset
select id::text as reader_user_id
from auth.users
where email = 'fixture-leitura@geef.local'
\gset
select id::text as finance_user_id
from auth.users
where email = 'fixture-financeiro@geef.local'
\gset
select id::text as consult_permission_id
from public.rbac_permissions
where permission_key = 'pode_biblioteca_consultar'
\gset
select id::text as operate_permission_id
from public.rbac_permissions
where permission_key = 'pode_biblioteca_operar'
\gset
select (current_date - 3)::date as test_day \gset

do $$
begin
  if exists (
    select 1
    from unnest(array['anon', 'authenticated']) as role_name
    where has_table_privilege(role_name, 'public.biblioteca_visitas', 'select')
      or has_table_privilege(role_name, 'public.biblioteca_visitas', 'insert')
      or has_table_privilege(role_name, 'public.biblioteca_visitas', 'update')
      or has_table_privilege(role_name, 'public.biblioteca_visitas', 'delete')
  ) then
    raise exception 'Anônimo ou autenticado recebeu acesso direto à tabela de visitas.';
  end if;
  if has_function_privilege('anon', 'public.biblioteca_registrar_visitas(date,text,integer,text,uuid)', 'EXECUTE') then
    raise exception 'Anônimo recebeu execução do contador de visitas.';
  end if;
  if has_function_privilege('anon', 'public.biblioteca_resumo_visitas(date,date)', 'EXECUTE') then
    raise exception 'Anônimo recebeu execução do resumo de visitas.';
  end if;
  if not (select relrowsecurity from pg_class where oid = 'public.biblioteca_visitas'::regclass) then
    raise exception 'A tabela de visitas está sem RLS.';
  end if;
end;
$$;

set local role authenticated;
select set_config('request.jwt.claims', jsonb_build_object(
  'role', 'authenticated',
  'sub', :'biblioteca_user_id',
  'app_metadata', jsonb_build_object('site_role', 'administrador')
)::text, true);

select gen_random_uuid()::text as visitor_request_key \gset
select set_config('qa.visitor_request_key', :'visitor_request_key', true);
select public.biblioteca_registrar_visitas(:'test_day'::date, 'visitante', 4, null, :'visitor_request_key'::uuid)::text as visitor_entry_id \gset
select public.biblioteca_registrar_visitas(:'test_day'::date, 'visitante', 4, null, :'visitor_request_key'::uuid)::text as visitor_duplicate_id \gset
select set_config('qa.visitor_entry_id', :'visitor_entry_id', true);
select set_config('qa.visitor_duplicate_id', :'visitor_duplicate_id', true);
do $$
begin
  if current_setting('qa.visitor_entry_id') <> current_setting('qa.visitor_duplicate_id') then
    raise exception 'Repetição idempotente não retornou o mesmo evento.';
  end if;
  begin
    perform public.biblioteca_registrar_visitas(
      current_date - 3, 'visitante', 5, null, current_setting('qa.visitor_request_key')::uuid
    );
    raise exception 'A mesma chave foi aceita com outra quantidade.';
  exception when unique_violation then
    null;
  end;
end;
$$;
select gen_random_uuid()::text as associate_request_key \gset
select public.biblioteca_registrar_visitas(:'test_day'::date, 'associado', 2, null, :'associate_request_key'::uuid);
select gen_random_uuid()::text as correction_request_key \gset
select public.biblioteca_registrar_visitas(:'test_day'::date, 'visitante', -1, 'Correção de contagem QA', :'correction_request_key'::uuid);

do $$
declare
  v_associados bigint;
  v_visitantes bigint;
begin
  select resumo.associados, resumo.visitantes
  into v_associados, v_visitantes
  from public.biblioteca_resumo_visitas(current_date - 3, current_date - 3) resumo;
  if v_associados <> 2 or v_visitantes <> 3 then
    raise exception 'Resumo incorreto: associados %, visitantes %.', v_associados, v_visitantes;
  end if;
  begin
    perform public.biblioteca_registrar_visitas(current_date - 3, 'visitante', -4, 'Correção excedente QA', gen_random_uuid());
    raise exception 'A contagem diária aceitou saldo abaixo de zero.';
  exception when check_violation then
    null;
  end;
  begin
    perform public.biblioteca_registrar_visitas(current_date, 'visitante', -1, null, gen_random_uuid());
    raise exception 'A correção negativa sem justificativa foi aceita.';
  exception when check_violation then
    null;
  end;
  begin
    perform public.biblioteca_registrar_visitas(current_date + 1, 'visitante', 1, null, gen_random_uuid());
    raise exception 'O contador aceitou uma visita futura.';
  exception when check_violation then
    null;
  end;
end;
$$;

do $$
declare
  v_index integer;
  v_limited boolean := false;
begin
  for v_index in 1..57 loop
    perform public.biblioteca_registrar_visitas(
      current_date - 3, 'visitante', 1, null, gen_random_uuid()
    );
  end loop;
  begin
    perform public.biblioteca_registrar_visitas(
      current_date - 3, 'visitante', 1, null, gen_random_uuid()
    );
  exception when check_violation then
    v_limited := sqlerrm like '%excedeu 60 lançamentos%';
  end;
  if not v_limited then
    raise exception 'O contador não aplicou o limite de 60 lançamentos por hora.';
  end if;
  perform public.biblioteca_registrar_visitas(
    current_date - 3, 'visitante', 4, null, current_setting('qa.visitor_request_key')::uuid
  );
end;
$$;

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'admin_user_id', true);
select set_config('request.jwt.claims', '{"sub":"' || :'admin_user_id' || '","app_metadata":{"site_role":"administrador"}}', true);
select public.rbac_criar_papel(
  'custom:qa-contador-visitas-consulta', 'QA contador visitas consulta', 'biblioteca', null,
  array[:'consult_permission_id'::uuid]
)::text as consult_role_id \gset
select public.rbac_set_user_role(:'reader_user_id'::uuid, :'consult_role_id'::uuid, true);
select public.rbac_set_permission_override(:'reader_user_id'::uuid, :'operate_permission_id'::uuid, false);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'reader_user_id', true);
select set_config('request.jwt.claims', jsonb_build_object(
  'role', 'authenticated',
  'sub', :'reader_user_id',
  'app_metadata', jsonb_build_object('perfil', 'leitor')
)::text, true);
do $$
begin
  if not public.has_system_permission('pode_biblioteca_consultar')
    or public.has_system_permission('pode_biblioteca_operar') then
    raise exception 'Papel de consulta não foi isolado corretamente.';
  end if;
  perform public.biblioteca_resumo_visitas(current_date - 3, current_date - 3);
  begin
    perform public.biblioteca_registrar_visitas(current_date, 'visitante', 1, null);
    raise exception 'Papel de consulta registrou visitas.';
  exception when insufficient_privilege then
    null;
  end;
end;
$$;

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'finance_user_id', true);
select set_config('request.jwt.claims', '{"sub":"' || :'finance_user_id' || '","app_metadata":{"perfil":"financeiro"}}', true);
do $$
begin
  begin
    perform public.biblioteca_resumo_visitas(current_date - 3, current_date);
    raise exception 'Perfil sem permissão consultou o contador de visitas.';
  exception when insufficient_privilege then
    null;
  end;
  begin
    perform public.biblioteca_registrar_visitas(current_date, 'visitante', 1, null);
    raise exception 'Perfil sem permissão registrou visitas.';
  exception when insufficient_privilege then
    null;
  end;
end;
$$;

reset role;
rollback;
\echo 'Contador agregado de visitas, ajustes, datas, RBAC e ausência de leitura direta aprovados; dados revertidos.'
