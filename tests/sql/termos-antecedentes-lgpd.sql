\set ON_ERROR_STOP on
begin;

select id::text as admin_user_id from auth.users where email = 'qa-admin@geef.local' \gset
select id::text as presidente_user_id from auth.users where email = 'qa-presidente@geef.local' \gset
select id::text as tesoureiro_user_id from auth.users where email = 'qa-tesoureiro@geef.local' \gset
select id::text as tarefeiro_user_id from auth.users where email = 'qa-tarefeiro@geef.local' \gset

select pessoa_id::text as tarefeiro_pessoa_id from public.usuarios_sistema where id = :'tarefeiro_user_id'::uuid \gset
select id::text as modelo_vol_id from public.documentos_modelo where codigo = 'TERMO_VOLUNTARIADO_GEEF' \gset
select id::text as modelo_img_id from public.documentos_modelo where codigo = 'AUTH_IMAGEM_VOZ_ADULTO' \gset

-- 1) Tarefeiro assina termo de voluntariado e autorização de imagem/voz com hash SHA-256 + consentimento LGPD.
set local role authenticated;
select set_config('request.jwt.claim.sub', :'tarefeiro_user_id', true);

select ((public.titular_assinar_termo(:'modelo_vol_id'::uuid, 'servico_voluntario', 'site')).id)::text as termo_vol_id \gset
select ((public.titular_assinar_termo(:'modelo_img_id'::uuid, 'uso_imagem_voz_adulto', 'site')).id)::text as termo_img_id \gset
reset role;

select set_config('qa.termo_vol_id', :'termo_vol_id', true);
select set_config('qa.tarefeiro_pessoa_id', :'tarefeiro_pessoa_id', true);

do $$
begin
  if not exists (
    select 1 from public.termos_assinados
    where id = current_setting('qa.termo_vol_id')::uuid
      and aceite_digital is true
      and char_length(hash_conteudo) = 64
  ) then
    raise exception 'Assinatura digital não gravou aceite e hash SHA-256 esperado';
  end if;
  if not exists (
    select 1 from public.consentimentos_lgpd
    where pessoa_id = current_setting('qa.tarefeiro_pessoa_id')::uuid
      and finalidade = 'uso_imagem_voz_adulto'
      and status = 'ativo'
  ) then
    raise exception 'Consentimento de uso de imagem e voz não foi registrado';
  end if;
end;
$$;

-- 2) Presidente registra antecedentes criminais (com validade futura e validade próxima <= 30 dias).
set local role authenticated;
select set_config('request.jwt.claim.sub', :'presidente_user_id', true);

select ((public.evangelizacao_registrar_antecedente(
  p_pessoa_id => :'tarefeiro_pessoa_id'::uuid,
  p_orgao_emissor => 'Polícia Federal QA',
  p_data_emissao => current_date - 10,
  p_data_validade => current_date + 20,
  p_status => 'valido',
  p_protocolo => 'PF-QA-001',
  p_observacao_restrita => 'Registro restrito sintético'
)).id)::text as ant_id \gset
reset role;

select set_config('qa.ant_id', :'ant_id', true);

do $$
declare v_status text; v_deleted boolean := false;
begin
  select status into v_status from public.evangelizacao_antecedentes where id = current_setting('qa.ant_id')::uuid;
  if v_status <> 'a_vencer' then
    raise exception 'Certidão com validade em 20 dias deveria receber status a_vencer, recebeu %', v_status;
  end if;
  begin
    delete from public.evangelizacao_antecedentes where id = current_setting('qa.ant_id')::uuid;
  exception when raise_exception then
    v_deleted := true;
  end;
  if not v_deleted then
    raise exception 'Histórico de antecedentes permitiu exclusão';
  end if;
end;
$$;

-- 3) Tarefeiro, Tesoureiro e anon bloqueados em antecedentes criminais.
set local role authenticated;
select set_config('request.jwt.claim.sub', :'tarefeiro_user_id', true);
do $$
declare v_rows integer; v_denied boolean := false;
begin
  select count(*) into v_rows from public.evangelizacao_antecedentes;
  if v_rows <> 0 then raise exception 'Tarefeiro conseguiu ler antecedentes criminais'; end if;
  begin
    perform public.evangelizacao_registrar_antecedente(
      current_setting('qa.tarefeiro_pessoa_id')::uuid, 'PF', current_date, current_date + 90
    );
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'Tarefeiro conseguiu registrar antecedentes criminais'; end if;
end;
$$;
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', :'tesoureiro_user_id', true);
do $$
declare v_rows integer;
begin
  select count(*) into v_rows from public.evangelizacao_antecedentes;
  if v_rows <> 0 then raise exception 'Tesoureiro conseguiu ler antecedentes criminais'; end if;
end;
$$;
reset role;

set local role anon;
do $$
declare v_denied boolean := false;
begin
  begin
    perform public.evangelizacao_registrar_antecedente(
      current_setting('qa.tarefeiro_pessoa_id')::uuid, 'PF', current_date, current_date + 90
    );
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'anon executou evangelizacao_registrar_antecedente'; end if;
end;
$$;
reset role;

rollback;
\echo 'Termos digitais com hash SHA-256, consentimento imagem/voz e antecedentes imutáveis com RLS estrita validados.'
