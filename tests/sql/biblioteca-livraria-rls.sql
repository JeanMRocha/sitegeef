\set ON_ERROR_STOP on
begin;
select id::text as biblioteca_user_id from auth.users where email = 'fixture-biblioteca@geef.local' \gset
select id::text as livraria_user_id from auth.users where email = 'fixture-livraria@geef.local' \gset
select id::text as financeiro_user_id from auth.users where email = 'fixture-financeiro@geef.local' \gset
select id::text as admin_user_id from auth.users where email = 'fixture-admin@geef.local' \gset
select id::text as leitura_user_id from auth.users where email = 'fixture-leitura@geef.local' \gset
select id::text as qa_catalog_book_id from public.catalogo_livros where titulo = 'Acervo sintético de QA' limit 1 \gset
select id::text as approval_permission_id from public.rbac_permissions where permission_key = 'pode_aprovar_aquisicoes_biblioteca' \gset
update public.catalogo_livros set classificacao = '133.9' where id = :'qa_catalog_book_id'::uuid;
-- Mantém o empréstimo sintético dentro do dia do banco, inclusive após virada UTC.
update public.emprestimos set data_retirada = current_date
where exemplar_id = (select id from public.exemplares where codigo = 'QA-BIB-001')
  and status = 'em_aberto';

do $$
begin
  if not exists (select 1 from public.catalogo_livro_assuntos rel join public.catalogo_livros livro on livro.id = rel.livro_id where livro.titulo = 'Acervo sintético de QA' and rel.principal) then
    raise exception 'assunto principal do catálogo importado não foi sincronizado';
  end if;
end;
$$;

do $$
begin
  if not exists (select 1 from public.pessoas_allowlist where lower(email) = 'fixture-biblioteca@geef.local' and ativo) then
    raise exception 'fixture-biblioteca não foi incluído na allowlist local de login';
  end if;
  if not exists (select 1 from public.emprestimos e join public.exemplares c on c.id = e.exemplar_id where c.codigo = 'QA-BIB-001' and e.status = 'em_aberto') then
    raise exception 'empréstimo sintético do relatório não foi importado';
  end if;
end;
$$;

set local role authenticated;
select set_config('request.jwt.claim.sub', :'biblioteca_user_id', true);
insert into public.catalogo_identificadores (livro_id, tipo, valor)
values (:'qa_catalog_book_id'::uuid, 'outro', 'GEEF-QA-RLS-ALT-2026');
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'livraria_user_id', true);
select set_config('qa.catalog_book_id', :'qa_catalog_book_id', true);
do $$
declare v_denied boolean := false;
begin
  begin
    insert into public.catalogo_identificadores (livro_id, tipo, valor)
    values (current_setting('qa.catalog_book_id')::uuid, 'outro', 'GEEF-QA-LIVRARIA-NEGADO');
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'Livraria escreveu identificador bibliográfico alternativo'; end if;
end;
$$;
reset role;
set local role anon;
do $$
begin
  if not exists (select 1 from public.biblioteca_buscar_catalogo_publico('Equipe QA')) then
    raise exception 'busca pública indexada não encontrou título de autor do fixture';
  end if;
  if not exists (select 1 from public.biblioteca_buscar_catalogo_publico('GEEF-QA-RLS-ALT-2026')) then
    raise exception 'busca pública não encontrou identificador alternativo';
  end if;
  if not exists (select 1 from public.biblioteca_buscar_catalogo_avancada(p_titulo => 'Acervo sintético', p_autor => 'Equipe QA', p_editora => 'GEEF QA', p_categoria => 'QA')) then
    raise exception 'busca avançada não combinou título, autor, editora e categoria';
  end if;
  if not exists (select 1 from public.biblioteca_buscar_catalogo_avancada(p_busca => 'Acervo sintitico de QA')) then
    raise exception 'busca pública aproximada não tolerou erro de digitação no título';
  end if;
  if not exists (
    select 1 from public.biblioteca_buscar_catalogo_publico_paginado_com_disponibilidade(
      p_busca => 'Acervo sintitico de QA'
    ) where obra_id is not null
  ) then
    raise exception 'paginação do OPAC não exibiu resultado aproximado';
  end if;
  if not exists (select 1 from public.biblioteca_buscar_catalogo_avancada(p_isbn => 'GEEF-QA-ALT-2026')) then
    raise exception 'busca avançada não encontrou identificador alternativo';
  end if;
  if exists (select 1 from public.biblioteca_buscar_catalogo_avancada(p_titulo => 'Acervo sintético', p_autor => 'Autor inexistente')) then
    raise exception 'busca avançada ignorou filtros combinados';
  end if;
  if exists (select 1 from public.biblioteca_buscar_catalogo_avancada(p_autor => 'Equipe%QA')) then
    raise exception 'busca avançada não escapou curinga fornecido pelo usuário';
  end if;
  if exists (select 1 from public.biblioteca_buscar_catalogo_publico('Equipe%QA')) then
    raise exception 'busca pública não escapou curinga fornecido pelo usuário';
  end if;
  begin
    perform * from public.library_admin_catalog_page(1, null, 'titulo', 'asc');
    raise exception 'consulta anônima acessou listagem administrativa do catálogo';
  exception when insufficient_privilege then
    null;
  end;
end;
$$;
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', :'biblioteca_user_id', true);
do $$
begin
  if not public.can_access_library_module('biblioteca') then
    raise exception 'fixture-biblioteca não recebeu acesso ao módulo';
  end if;
  if public.can_access_library_module('livraria') then
    raise exception 'biblioteca recebeu acesso indevido à livraria';
  end if;
end;
$$;

reset role;
insert into public.rbac_roles (role_key, nome, modulo)
values ('qa:escalas', 'QA Escalas', 'escalas') returning id::text as qa_role_id \gset
insert into public.rbac_role_permissions (role_id, permission_id)
select :'qa_role_id'::uuid, id from public.rbac_permissions where permission_key = 'pode_escalas';
set local role authenticated;
select set_config('request.jwt.claim.sub', :'admin_user_id', true);
select public.rbac_set_user_role(:'leitura_user_id'::uuid, :'qa_role_id'::uuid, true);
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'leitura_user_id', true);
do $$
begin
  if (public.get_my_system_permissions() ->> 'pode_escalas')::boolean is not true then
    raise exception 'interface não recebeu permissão efetiva atribuída por RBAC';
  end if;
end;
$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'admin_user_id', true);
select public.rbac_set_permission_override(:'leitura_user_id'::uuid,
  (select id from public.rbac_permissions where permission_key = 'pode_escalas'), false);
do $$
begin
  if (select count(*) from public.rbac_audit_log where recurso in ('rbac_user_roles','rbac_permission_overrides')) <> 2 then
    raise exception 'alterações RBAC não registraram auditoria';
  end if;
end;
$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'leitura_user_id', true);
do $$
begin
  if (public.get_my_system_permissions() ->> 'pode_escalas')::boolean is not false then
    raise exception 'override de negação não chegou às permissões efetivas';
  end if;
  if public.has_system_permission('pode_escalas') then
    raise exception 'override negativo não teve precedência sobre o papel RBAC';
  end if;
  if public.has_system_permission('pode_biblioteca') then
    raise exception 'papel de Escalas concedeu acesso indevido à Biblioteca';
  end if;
end;
$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'admin_user_id', true);
select public.rbac_clear_permission_override(:'leitura_user_id'::uuid,
  (select id from public.rbac_permissions where permission_key = 'pode_escalas'));
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'leitura_user_id', true);
do $$
begin
  if not public.has_system_permission('pode_escalas') then
    raise exception 'limpeza do override não restaurou a permissão do papel';
  end if;
end;
$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'admin_user_id', true);
select public.admin_update_system_user(:'leitura_user_id'::uuid, jsonb_build_object('perfil', 'bibliotecario'));
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'leitura_user_id', true);
do $$
begin
  if not public.has_system_permission('pode_biblioteca') then
    raise exception 'mudança de perfil não sincronizou papel legado';
  end if;
end;
$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'admin_user_id', true);
select public.admin_update_system_user(:'leitura_user_id'::uuid, jsonb_build_object('perfil', 'leitor'));
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'leitura_user_id', true);
do $$
begin
  if public.has_system_permission('pode_biblioteca') then
    raise exception 'papel legado antigo permaneceu após mudança de perfil';
  end if;
end;
$$;

reset role;
select id::text as associacao_pessoa_id from public.pessoas where nome = 'Leitor sem associação QA' and status = 'ativo' limit 1 \gset
set local role authenticated;
select set_config('request.jwt.claim.sub', :'biblioteca_user_id', true);
select public.biblioteca_criar_associacao(:'associacao_pessoa_id'::uuid, current_date - 1, null, 'QA Biblioteca')::text as qa_association_id \gset
select set_config('test.qa_association_id', :'qa_association_id', true);
do $$
begin
  if not exists (
    select 1 from public.biblioteca_listar_associacoes_v2(
      (select codigo_cartao from public.biblioteca_listar_associacoes_v2(null) where id = current_setting('test.qa_association_id')::uuid)
    ) where id = current_setting('test.qa_association_id')::uuid
  ) then
    raise exception 'busca não encontrou associação pelo código de barras';
  end if;
  if not exists (
    select 1 from public.biblioteca_listar_associacoes_v2(null)
    where id = current_setting('test.qa_association_id')::uuid and codigo_cartao ~ '^GEEF-BIB-[0-9]{8,}$'
  ) then
    raise exception 'associação não recebeu código permanente de carteirinha';
  end if;
end;
$$;
reset role;
do $$
declare v_denied boolean := false;
begin
  begin
    update public.biblioteca_associacoes
    set codigo_cartao = 'GEEF-BIB-99999999'
    where id = current_setting('test.qa_association_id')::uuid;
  exception when check_violation then v_denied := true;
  end;
  if not v_denied then raise exception 'código permanente da carteirinha pôde ser alterado'; end if;
end;
$$;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'biblioteca_user_id', true);
select public.biblioteca_criar_tipo_associacao('QA Tipo Biblioteca', 'Classificação sintética')::text as qa_membership_type_id \gset
select id::text as qa_duration_person_id from public.biblioteca_buscar_pessoas_associacao(null)
where id <> :'associacao_pessoa_id'::uuid
limit 1 \gset
select public.biblioteca_criar_tipo_associacao_v2('QA Vigência 30 dias', null, 30)::text as qa_duration_type_id \gset
select public.biblioteca_criar_associacao_v2(:'qa_duration_person_id'::uuid, current_date - 30, null, 'Vigência padrão QA', :'qa_duration_type_id'::uuid)::text as qa_duration_association_id \gset
select public.biblioteca_renovar_associacao(:'qa_duration_association_id'::uuid, current_date, null, :'qa_duration_type_id'::uuid, 'Renovação padrão QA')::text as qa_duration_renewed_id \gset
select set_config('test.qa_duration_association_id', :'qa_duration_association_id', true);
select set_config('test.qa_duration_renewed_id', :'qa_duration_renewed_id', true);
do $$
begin
  if (select fim_em from public.biblioteca_listar_associacoes_v2(null) where id = current_setting('test.qa_duration_association_id')::uuid) <> current_date - 1 then
    raise exception 'tipo não calculou fim inclusivo de 30 dias na adesão';
  end if;
  if (select fim_em from public.biblioteca_listar_associacoes_v2(null) where id = current_setting('test.qa_duration_renewed_id')::uuid) <> current_date + 29 then
    raise exception 'tipo não calculou fim inclusivo de 30 dias na renovação';
  end if;
end;
$$;
select public.biblioteca_atualizar_associacao_status(:'qa_duration_renewed_id'::uuid, 'encerrado', current_date);
select public.biblioteca_atualizar_tipo_associacao(:'qa_association_id'::uuid, :'qa_membership_type_id'::uuid);
select set_config('test.associacao_pessoa_id', :'associacao_pessoa_id', true);
select set_config('test.qa_association_id', :'qa_association_id', true);
select set_config('test.qa_membership_type_id', :'qa_membership_type_id', true);
do $$
begin
  if not exists (
    select 1 from public.biblioteca_listar_associacoes(null)
    where pessoa_id = current_setting('test.associacao_pessoa_id')::uuid and status = 'ativo'
  ) then
    raise exception 'associação de Biblioteca não foi criada';
  end if;
  if not exists (
    select 1 from public.biblioteca_listar_associacoes_v2(null)
    where id = current_setting('test.qa_association_id')::uuid
      and tipo_associacao_id = current_setting('test.qa_membership_type_id')::uuid
      and tipo_associacao_nome = 'QA Tipo Biblioteca'
  ) then
    raise exception 'tipo de associação não foi classificado ou listado';
  end if;
  begin
    perform public.biblioteca_criar_associacao(current_setting('test.associacao_pessoa_id')::uuid);
    raise exception 'pessoa recebeu duas associações ativas';
  exception when unique_violation then
    null;
  end;
end;
$$;
select public.biblioteca_renovar_associacao(
  current_setting('test.qa_association_id')::uuid,
  current_date, current_date + 60,
  current_setting('test.qa_membership_type_id')::uuid,
  'Renovação QA'
)::text as qa_renewed_association_id \gset
select set_config('test.qa_renewed_association_id', :'qa_renewed_association_id', true);
do $$
declare v_rejected boolean := false;
begin
  begin
    perform public.biblioteca_renovar_associacao(
      current_setting('test.qa_renewed_association_id')::uuid,
      current_date + 15, current_date + 90,
      current_setting('test.qa_membership_type_id')::uuid,
      'Sobreposição QA'
    );
  exception when check_violation then v_rejected := true;
  end;
  if not v_rejected then raise exception 'renovação sobreposta foi aceita'; end if;
  if not exists (
    select 1 from public.biblioteca_listar_associacoes_v2(null)
    where id = current_setting('test.qa_renewed_association_id')::uuid
      and status = 'ativo' and inicio_em = current_date
  ) then
    raise exception 'renovação recusada alterou a vigência ativa';
  end if;
  if not exists (
    select 1 from public.biblioteca_listar_associacoes_v2(null)
    where id = current_setting('test.qa_association_id')::uuid
      and status = 'encerrado' and fim_em = current_date - 1
  ) then
    raise exception 'vigência anterior não foi encerrada na véspera';
  end if;
  v_rejected := false;
  begin
    perform public.biblioteca_renovar_associacao(
      current_setting('test.qa_renewed_association_id')::uuid,
      current_date + 90, null,
      current_setting('test.qa_membership_type_id')::uuid,
      'Início futuro QA'
    );
  exception when check_violation then v_rejected := true;
  end;
  if not v_rejected then raise exception 'início futuro de renovação foi aceito'; end if;
end;
$$;
select public.biblioteca_definir_tipo_associacao_ativo(current_setting('test.qa_membership_type_id')::uuid, false);
select public.biblioteca_atualizar_tipo_associacao(current_setting('test.qa_association_id')::uuid, current_setting('test.qa_membership_type_id')::uuid);
do $$
begin
  if not exists (
    select 1 from public.biblioteca_listar_tipos_associacao(true)
    where id = current_setting('test.qa_membership_type_id')::uuid and not ativo
  ) then
    raise exception 'tipo inativo não ficou disponível para histórico';
  end if;
  if exists (
    select 1 from public.biblioteca_listar_tipos_associacao(false)
    where id = current_setting('test.qa_membership_type_id')::uuid
  ) then
    raise exception 'tipo inativo apareceu como opção de novo cadastro';
  end if;
  if not exists (
    select 1 from public.biblioteca_listar_associacoes_v2(null)
    where id = current_setting('test.qa_association_id')::uuid
      and tipo_associacao_id = current_setting('test.qa_membership_type_id')::uuid
  ) then
    raise exception 'desativação removeu classificação histórica';
  end if;
  if not exists (
    select 1 from public.biblioteca_listar_associacoes_v2(null)
    where id = current_setting('test.qa_renewed_association_id')::uuid and status = 'ativo'
  ) then
    raise exception 'renovação não manteve uma única vigência ativa';
  end if;
  if (select count(*) from public.biblioteca_listar_historico_associacao(current_setting('test.qa_association_id')::uuid)) < 3 then
    raise exception 'criação, classificação e encerramento não foram auditados';
  end if;
  if not exists (
    select 1 from public.biblioteca_listar_historico_associacao(current_setting('test.qa_association_id')::uuid)
    where acao = 'status_alterado' and 'status' = any(campos_alterados)
  ) then
    raise exception 'mudança de estado não apareceu na auditoria';
  end if;
  if not exists (
    select 1 from public.biblioteca_listar_historico_associacao(current_setting('test.qa_renewed_association_id')::uuid)
    where acao = 'criada' and pessoa_nome is not null
  ) then
    raise exception 'nova vigência não apareceu na auditoria';
  end if;
end;
$$;
reset role;
do $$
declare v_rejected boolean := false;
begin
  begin
    delete from public.biblioteca_associacoes where id = current_setting('test.qa_association_id')::uuid;
  exception when check_violation then v_rejected := true;
  end;
  if not v_rejected then raise exception 'associação histórica foi excluída'; end if;
end;
$$;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'livraria_user_id', true);
do $$
declare v_denied boolean := false;
begin
  begin
    perform * from public.biblioteca_listar_historico_associacao(current_setting('test.qa_association_id')::uuid);
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'perfil Livraria acessou auditoria da Biblioteca'; end if;
end;
$$;
reset role;
update public.usuarios_sistema set pessoa_id = current_setting('test.associacao_pessoa_id')::uuid where id = :'leitura_user_id'::uuid;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'livraria_user_id', true);
do $$
declare v_denied boolean := false;
begin
  begin
    perform public.biblioteca_listar_associacoes(null);
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'usuário de Livraria acessou associações da Biblioteca'; end if;
  v_denied := false;
  begin
    perform public.biblioteca_listar_tipos_associacao(false);
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'usuário de Livraria consultou tipos da Biblioteca'; end if;
  v_denied := false;
  begin
    perform public.biblioteca_criar_tipo_associacao('QA Tipo Negado', null);
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'usuário de Livraria criou tipo da Biblioteca'; end if;
  v_denied := false;
  begin
    perform public.biblioteca_renovar_associacao(
      current_setting('test.qa_renewed_association_id')::uuid,
      current_date + 90, null, null, 'renovação não autorizada'
    );
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'usuário de Livraria renovou associação da Biblioteca'; end if;
end;
$$;

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'biblioteca_user_id', true);
insert into public.biblioteca_relatorios_salvos (nome, filtros)
values ('QA circulação mensal', '{"from":"2026-11-01","to":"2026-11-30","datasets":["gerais","atrasados","tendencias"],"metrics":["obrasAtivas","multasPendentes","disponibilidadePercentual"],"formulas":[{"nome":"Índice QA","expressao":"(exemplaresDisponiveis / exemplaresTotal) * 100"}],"breakdown":"classificacao"}'::jsonb)
returning id::text as qa_saved_report_id \gset
select set_config('qa.saved_report_id', :'qa_saved_report_id', true);
do $$
begin
  if (select count(*) from public.biblioteca_relatorios_salvos where id = current_setting('qa.saved_report_id')::uuid) <> 1 then
    raise exception 'bibliotecário não conseguiu ler sua definição de relatório';
  end if;
  if (select filtros->'datasets' from public.biblioteca_relatorios_salvos where id = current_setting('qa.saved_report_id')::uuid) <> '["gerais", "atrasados", "tendencias"]'::jsonb then
    raise exception 'a composição de datasets não foi persistida';
  end if;
  if (select filtros->'metrics' from public.biblioteca_relatorios_salvos where id = current_setting('qa.saved_report_id')::uuid) <> '["obrasAtivas", "multasPendentes", "disponibilidadePercentual"]'::jsonb then
    raise exception 'a seleção das métricas não foi persistida';
  end if;
  if (select filtros->'formulas' from public.biblioteca_relatorios_salvos where id = current_setting('qa.saved_report_id')::uuid) <> '[{"nome":"Índice QA", "expressao":"(exemplaresDisponiveis / exemplaresTotal) * 100"}]'::jsonb then
    raise exception 'a fórmula segura não foi persistida';
  end if;
  if (select filtros->>'breakdown' from public.biblioteca_relatorios_salvos where id = current_setting('qa.saved_report_id')::uuid) <> 'classificacao' then
    raise exception 'a agregação não foi persistida';
  end if;
  if not exists (select 1 from public.library_report_breakdown('classificacao') where label = '133.9' and obras > 0) then
    raise exception 'relatório por classificação não agregou a classificação bibliográfica do acervo';
  end if;
  if not exists (
    select 1 from public.library_admin_catalog_page(1, 'Acervo sintético de QA', 'isbn', 'asc')
    where titulo = 'Acervo sintético de QA' and total = 1
  ) then
    raise exception 'lista administrativa não aplicou busca e ordenação por ISBN';
  end if;
  if not exists (
    select 1 from public.library_admin_catalog_page(1, null, 'exemplares', 'desc')
    where total > 0 and copias >= 0
  ) then
    raise exception 'lista administrativa não agregou cópias para ordenação';
  end if;
  begin
    perform * from public.library_admin_catalog_page(1, null, 'service_role', 'asc');
    raise exception 'lista administrativa aceitou ordenação fora da lista';
  exception when sqlstate '22023' then
    null;
  end;
  begin
    insert into public.biblioteca_relatorios_salvos (nome, filtros)
    values ('QA dataset inválido', '{"datasets":["financeiro_privado"]}'::jsonb);
    raise exception 'a tabela aceitou um dataset fora da lista';
  exception when check_violation then
    null;
  end;
  begin
    insert into public.biblioteca_relatorios_salvos (nome, filtros)
    values ('QA métrica inválida', '{"metrics":["serviceRoleToken"]}'::jsonb);
    raise exception 'a tabela aceitou uma métrica fora da lista';
  exception when check_violation then
    null;
  end;
  begin
    insert into public.biblioteca_relatorios_salvos (nome, filtros)
    values ('QA fórmula inválida', '{"formulas":[{"nome":"Atalho","expressao":"select 1"}]}'::jsonb);
    raise exception 'a tabela aceitou sintaxe fora do conjunto permitido';
  exception when check_violation then
    null;
  end;
  begin
    insert into public.biblioteca_relatorios_salvos (nome, filtros)
    values ('QA agregação inválida', '{"breakdown":"service_role"}'::jsonb);
    raise exception 'a tabela aceitou dimensão de agregação fora da lista';
  exception when check_violation then
    null;
  end;
end;
$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'financeiro_user_id', true);
do $$
begin
  if exists (select 1 from public.biblioteca_relatorios_salvos where id = current_setting('qa.saved_report_id')::uuid) then
    raise exception 'usuário de financeiro leu definição privada da Biblioteca';
  end if;
end;
$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'admin_user_id', true);
do $$
begin
  if not public.can_access_library_module('biblioteca') then
    raise exception 'administrador não recebeu acesso à Biblioteca para o teste de privacidade';
  end if;
  if exists (select 1 from public.biblioteca_relatorios_salvos where id = current_setting('qa.saved_report_id')::uuid) then
    raise exception 'outro operador leu definição pessoal do criador';
  end if;
end;
$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'biblioteca_user_id', true);
delete from public.biblioteca_relatorios_salvos where id = :'qa_saved_report_id'::uuid;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'biblioteca_user_id', true);
select (public.library_create_work('__qa_rls_biblioteca__')).id as rls_obra_id \gset
reset role;
insert into public.exemplares (obra_id, codigo, situacao)
values (:'rls_obra_id'::uuid, '__qa_rls_biblioteca__', 'emprestado');
insert into public.emprestimos (exemplar_id, pessoa_id, prazo_devolucao, status)
select exemplar.id, pessoa.id, current_date + 7, 'em_aberto'
from public.exemplares exemplar
cross join lateral (select id from public.pessoas limit 1) pessoa
where exemplar.codigo = '__qa_rls_biblioteca__';

set local role authenticated;
select set_config('request.jwt.claim.sub', :'biblioteca_user_id', true);
do $$
begin
  if not exists (
    select 1 from public.emprestimos emprestimo
    join public.exemplares exemplar on exemplar.id = emprestimo.exemplar_id
    where exemplar.codigo = '__qa_rls_biblioteca__'
  ) then
    raise exception 'bibliotecário não consegue consultar empréstimos';
  end if;
  begin
    insert into public.produtos_livraria (titulo) values ('__qa_rls_biblioteca__');
    raise exception 'bibliotecário conseguiu gravar na livraria';
  exception when insufficient_privilege then
    null;
  end;
end;
$$;

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'livraria_user_id', true);
do $$
declare v_denied boolean := false;
begin
  begin
    perform public.biblioteca_definir_minimo_cotacoes_aquisicao(0);
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'Livraria alterou regra interna de aquisição da Biblioteca'; end if;
end;
$$;
do $$
begin
  if not public.can_access_library_module('livraria') then
    raise exception 'fixture-livraria não recebeu acesso ao módulo';
  end if;
  if exists (select 1 from public.biblioteca_configuracoes) then
    raise exception 'livraria recebeu leitura de regras internas da Biblioteca';
  end if;
  perform public.store_create_product('__qa_rls_livraria__');
end;
$$;

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'leitura_user_id', true);
do $$
begin
  if public.can_access_library_module('biblioteca') or public.can_access_library_module('livraria') then
    raise exception 'fixture-leitura recebeu acesso de equipe';
  end if;
  if exists (select 1 from public.emprestimos) then
    raise exception 'fixture-leitura consultou empréstimos protegidos';
  end if;
  if exists (select 1 from public.produtos_livraria) then
    raise exception 'fixture-leitura consultou produtos internos';
  end if;
  begin
    insert into public.obras (titulo) values ('__qa_rls_leitura__');
    raise exception 'fixture-leitura conseguiu cadastrar uma obra';
  exception when insufficient_privilege then
    null;
  end;
end;
$$;

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'biblioteca_user_id', true);
select (public.library_create_work('__qa_catalogo_compartilhado__', 'Autor QA', null, null, 'QA', null, null, 'adulto')).id as shared_obra_id \gset
select set_config('test.shared_obra_id', :'shared_obra_id', true) \gset

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'livraria_user_id', true);
select (public.store_create_product('__qa_catalogo_compartilhado__', 'Autor QA', 'QA', null, 0, 2, null, 4.50, null)).id as shared_produto_id \gset
select set_config('test.shared_produto_id', :'shared_produto_id', true) \gset

reset role;
do $$
begin
  if (select livro_id from public.obras where id = current_setting('test.shared_obra_id')::uuid)
     is distinct from (select livro_id from public.produtos_livraria where id = current_setting('test.shared_produto_id')::uuid) then
    raise exception 'Biblioteca e Livraria criaram cópias duplicadas do cadastro mestre';
  end if;
end;
$$;

set local role authenticated;
select set_config('request.jwt.claim.sub', :'biblioteca_user_id', true);
select public.library_update_work(current_setting('test.shared_obra_id')::uuid, '__qa_catalogo_atualizado__', 'Autor QA');
reset role;
do $$
begin
  if not exists (
    select 1 from public.catalogo_livros livro
    join public.obras obra on obra.livro_id = livro.id
    join public.produtos_livraria produto on produto.livro_id = livro.id
    where obra.id = current_setting('test.shared_obra_id')::uuid
      and produto.id = current_setting('test.shared_produto_id')::uuid
      and livro.titulo = '__qa_catalogo_atualizado__'
      and produto.titulo = livro.titulo
  ) then
    raise exception 'alteração do cadastro mestre não propagou para os dois módulos';
  end if;
end;
$$;

set local role authenticated;
select set_config('request.jwt.claim.sub', :'leitura_user_id', true);
select (public.library_reader_create_reservation(current_setting('test.shared_obra_id')::uuid)).id::text as reader_reserva_id \gset
select set_config('test.reader_reserva_id', :'reader_reserva_id', true);
do $$
begin
  if not exists (
    select 1 from public.reservas
    where id = current_setting('test.reader_reserva_id')::uuid and status = 'aguardando'
  ) then
    raise exception 'leitor não consegue consultar a própria reserva';
  end if;
end;
$$;
select public.library_reader_cancel_reservation(current_setting('test.reader_reserva_id')::uuid);
do $$
begin
  if not exists (select 1 from public.reservas where id = current_setting('test.reader_reserva_id')::uuid and status = 'cancelado') then
    raise exception 'leitor não cancelou a própria reserva';
  end if;
end;
$$;
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', :'livraria_user_id', true);
select (public.store_create_product('__qa_atomic_livraria__', null, null, null, 2, 2, null, 12.50, null)).id::text as atomic_produto_id \gset
select set_config('test.atomic_produto_id', :'atomic_produto_id', true) \gset
do $$
begin
  if not exists (
    select 1 from public.movimentos_livraria
    where produto_id = current_setting('test.atomic_produto_id')::uuid
      and tipo = 'entrada' and quantidade = 2 and valor_unit = 12.50
  ) then
    raise exception 'estoque inicial não criou movimento de entrada';
  end if;
end;
$$;
select (public.store_register_movement(:'atomic_produto_id'::uuid, null, 'venda', 1, null, null, 'pix', 'pago', null)).id::text as paid_movement_id \gset
select set_config('test.paid_movement_id', :'paid_movement_id', true);
do $$
declare
  v_denied boolean := false;
begin
  if not exists (
    select 1 from public.produtos_livraria
    where id = current_setting('test.atomic_produto_id')::uuid
      and qtd_estoque = 1 and status = 'disponivel'
  ) then
    raise exception 'venda não atualizou o saldo de estoque';
  end if;
  if not exists (
    select 1 from public.movimentos_livraria
    where produto_id = current_setting('test.atomic_produto_id')::uuid
      and tipo = 'venda' and quantidade = 1
      and valor_unit = 12.50 and valor_total = 12.50
  ) then
    raise exception 'venda não calculou o valor do movimento';
  end if;
  begin
    perform public.store_register_movement(current_setting('test.atomic_produto_id')::uuid, null, 'venda', 2);
  exception when check_violation then
    v_denied := true;
  end;
  if not v_denied then
    raise exception 'estoque negativo foi permitido';
  end if;
end;
$$;
select (public.store_register_movement(current_setting('test.atomic_produto_id')::uuid, null, 'venda', 1, null, null, null, 'pendente', null)).id::text as pending_movement_id \gset
select set_config('test.pending_movement_id', :'pending_movement_id', true);
select public.store_receive_pending_sale(current_setting('test.pending_movement_id')::uuid, 'dinheiro');
select public.store_receive_pending_sale(current_setting('test.pending_movement_id')::uuid, 'dinheiro');
do $$
begin
  if not exists (select 1 from public.movimentos_livraria where id = current_setting('test.pending_movement_id')::uuid and status_pagamento = 'pago' and forma_pagamento = 'dinheiro') then
    raise exception 'recebimento não atualizou a venda';
  end if;
end;
$$;

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'leitura_user_id', true);
do $$
declare
  v_denied boolean := false;
begin
  if exists (select 1 from public.produtos_livraria where id = current_setting('test.atomic_produto_id')::uuid) then
    raise exception 'perfil de leitura viu produto interno';
  end if;
  begin
    perform public.store_register_movement(current_setting('test.atomic_produto_id')::uuid, null, 'venda', 1);
  exception when insufficient_privilege then
    v_denied := true;
  end;
  if not v_denied then
    raise exception 'perfil de leitura executou RPC de estoque';
  end if;
end;
$$;

set local role authenticated;
select set_config('request.jwt.claim.sub', :'biblioteca_user_id', true);
select (public.library_create_work('__qa_atomic_biblioteca__')).id::text as atomic_obra_id \gset
reset role;
insert into public.exemplares (obra_id, codigo, situacao)
values (:'atomic_obra_id'::uuid, '__qa_atomic_biblioteca__', 'disponivel');
select id::text as atomic_exemplar_id from public.exemplares where codigo = '__qa_atomic_biblioteca__' \gset
insert into public.exemplares (obra_id, codigo, situacao)
values (:'atomic_obra_id'::uuid, '__qa_atomic_biblioteca_dois__', 'disponivel');
select id::text as atomic_exemplar_dois_id from public.exemplares where codigo = '__qa_atomic_biblioteca_dois__' \gset
select current_setting('test.associacao_pessoa_id') as atomic_pessoa_id \gset
select id::text as atomic_pessoa_dois_id from public.pessoas pessoa
where status = 'ativo' and not exists (select 1 from public.biblioteca_associacoes associacao where associacao.pessoa_id = pessoa.id and associacao.status = 'ativo')
limit 1 \gset

set local role authenticated;
select set_config('request.jwt.claim.sub', :'biblioteca_user_id', true);
select set_config('test.atomic_pessoa_nao_associada', :'atomic_pessoa_dois_id', true);
select set_config('test.atomic_exemplar_id', :'atomic_exemplar_id', true);
select set_config('test.atomic_exemplar_dois_id', :'atomic_exemplar_dois_id', true);
update public.biblioteca_configuracoes
set exige_associacao_ativa = true, multa_atraso_dia = 2, multa_atraso_maxima = 5,
  limite_emprestimos_pessoa = (select count(*) + 1 from public.emprestimos where pessoa_id = current_setting('test.associacao_pessoa_id')::uuid and status = 'em_aberto') where id is true;
do $$
declare
  v_denied boolean := false;
begin
  begin
    perform public.library_create_loan(
      current_setting('test.atomic_exemplar_id')::uuid,
      current_setting('test.atomic_pessoa_nao_associada')::uuid,
      current_date + 7,
      current_date
    );
  exception when check_violation then
    v_denied := true;
  end;
  if not v_denied then
    raise exception 'política de associação ativa não bloqueou pessoa não associada';
  end if;
end;
$$;
select set_config('test.atomic_reserva_id', (public.library_create_reservation(:'atomic_pessoa_id'::uuid, :'atomic_obra_id'::uuid)).id::text, true) \gset
select set_config('test.atomic_reserva_dois_id', (public.library_create_reservation(:'atomic_pessoa_dois_id'::uuid, :'atomic_obra_id'::uuid)).id::text, true) \gset
select set_config('test.atomic_exemplar_id', :'atomic_exemplar_id', true) \gset
do $$
declare
  v_denied boolean := false;
begin
  begin
    perform public.library_confirm_reservation(
      current_setting('test.atomic_reserva_dois_id')::uuid,
      current_setting('test.atomic_exemplar_id')::uuid
    );
  exception when check_violation then
    v_denied := true;
  end;
  if not v_denied then
    raise exception 'confirmação ignorou a ordem da fila';
  end if;
end;
$$;
select (public.library_create_loan(:'atomic_exemplar_id'::uuid, :'atomic_pessoa_id'::uuid, current_date + 7, current_date)).id as atomic_emprestimo_id \gset
select set_config('test.atomic_emprestimo_id', :'atomic_emprestimo_id', true);
do $$
declare v_denied boolean := false; v_abertos integer; v_limite integer;
begin
  select limite_emprestimos_pessoa into v_limite from public.biblioteca_configuracoes where id is true;
  select count(*) into v_abertos from public.emprestimos
    where pessoa_id = current_setting('test.associacao_pessoa_id')::uuid and status = 'em_aberto';
  if v_abertos <> v_limite then raise exception 'primeiro empréstimo não ocupou a última vaga configurada'; end if;
  begin
    perform public.library_create_loan(current_setting('test.atomic_exemplar_dois_id')::uuid,
      current_setting('test.associacao_pessoa_id')::uuid, current_date + 7, current_date);
  exception when check_violation then v_denied := true;
  end;
  if not v_denied then raise exception 'limite de empréstimos simultâneos foi excedido'; end if;
end;
$$;
do $$
begin
  if not exists (select 1 from public.biblioteca_emprestimo_eventos where emprestimo_id = current_setting('test.atomic_emprestimo_id')::uuid and tipo = 'criado') then
    raise exception 'criação de empréstimo não foi auditada';
  end if;
end;
$$;
update public.emprestimos set prazo_devolucao = current_date + 9 where id = current_setting('test.atomic_emprestimo_id')::uuid;
do $$
begin
  if not exists (select 1 from public.biblioteca_emprestimo_eventos where emprestimo_id = current_setting('test.atomic_emprestimo_id')::uuid and tipo = 'alterado') then
    raise exception 'alteração de prazo não foi auditada';
  end if;
end;
$$;
select public.library_renew_loan(current_setting('test.atomic_emprestimo_id')::uuid, current_date + 10, 'QA renovação');
do $$
begin
  begin
    perform public.library_renew_loan(current_setting('test.atomic_emprestimo_id')::uuid, current_date + 11, 'QA excede limite');
    raise exception 'limite de renovações não foi aplicado';
  exception when check_violation then
    null;
  end;
  if (select renovacoes from public.emprestimos where id = current_setting('test.atomic_emprestimo_id')::uuid) <> 1 then
    raise exception 'contagem de renovação incorreta';
  end if;
end;
$$;
update public.emprestimos set prazo_devolucao = current_date - 3 where id = current_setting('test.atomic_emprestimo_id')::uuid;
select public.library_return_loan(:'atomic_emprestimo_id'::uuid);
select set_config('test.atomic_emprestimo_dois_id',
  (public.library_create_loan(:'atomic_exemplar_dois_id'::uuid, :'atomic_pessoa_id'::uuid, current_date + 7, current_date)).id::text, true);
do $$
begin
  if not exists (
    select 1 from public.emprestimos
    where id = current_setting('test.atomic_emprestimo_dois_id')::uuid and status = 'em_aberto'
  ) then
    raise exception 'devolução não liberou vaga para novo empréstimo';
  end if;
end;
$$;
select id::text as qa_fine_id from public.biblioteca_multas where emprestimo_id = current_setting('test.atomic_emprestimo_id')::uuid \gset
select set_config('test.qa_fine_id', :'qa_fine_id', true);
do $$
begin
  if not exists (select 1 from public.biblioteca_multas where id = current_setting('test.qa_fine_id')::uuid and dias_atraso = 3 and valor_total = 5 and status = 'pendente') then
    raise exception 'multa por atraso não aplicou contagem e teto configurados';
  end if;
end;
$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'leitura_user_id', true);
do $$
begin
  if not exists (select 1 from public.biblioteca_multas where id = current_setting('test.qa_fine_id')::uuid) then
    raise exception 'leitor não consultou a própria multa';
  end if;
end;
$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'biblioteca_user_id', true);
do $$
begin
  if not exists (
    select 1 from public.exemplares
    where codigo = '__qa_atomic_biblioteca__' and situacao = 'reservado'
  ) then
    raise exception 'devolução não vinculou o exemplar à fila';
  end if;
  if not exists (
    select 1 from public.reservas
    where id = current_setting('test.atomic_reserva_id', true)::uuid
      and status = 'confirmado'
      and exemplar_id = (select id from public.exemplares where codigo = '__qa_atomic_biblioteca__')
  ) then
    raise exception 'devolução não confirmou a primeira reserva';
  end if;
  if not exists (
    select 1 from public.reservas
    where id = current_setting('test.atomic_reserva_dois_id', true)::uuid
      and status = 'aguardando'
  ) then
    raise exception 'devolução alterou a próxima reserva da fila';
  end if;
end;
$$;

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'leitura_user_id', true);
do $$
declare
  v_denied boolean := false;
begin
  begin
    perform public.library_return_loan((
      select id from public.emprestimos
      where exemplar_id = (select id from public.exemplares where codigo = '__qa_atomic_biblioteca__')
    ));
  exception when insufficient_privilege then
    v_denied := true;
  end;
  if not v_denied then
    raise exception 'perfil de leitura executou a RPC de devolução';
  end if;
end;
$$;

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'livraria_user_id', true);
do $$
begin
  if exists (select 1 from public.movimentos_financeiros) then
    raise exception 'perfil de Livraria acessou o razão financeiro';
  end if;
end;
$$;

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'financeiro_user_id', true);
insert into public.plano_contas (codigo, nome, tipo) values ('QA-LIVRARIA', 'Receita QA Livraria', 'receita') returning id::text as qa_conta_receita_id \gset
insert into public.centros_custo (nome) values ('QA Livraria') returning id::text as qa_centro_custo_id \gset
select set_config('test.qa_conta_receita_id', :'qa_conta_receita_id', true);
select set_config('test.qa_centro_custo_id', :'qa_centro_custo_id', true);
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'livraria_user_id', true);
do $$
declare
  v_denied boolean := false;
begin
  begin
    perform public.finance_configure_livraria(current_setting('test.qa_conta_receita_id')::uuid, current_setting('test.qa_centro_custo_id')::uuid);
  exception when insufficient_privilege then
    v_denied := true;
  end;
  if not v_denied then raise exception 'perfil Livraria alterou mapeamento contábil'; end if;
end;
$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'financeiro_user_id', true);
select public.finance_configure_livraria(:'qa_conta_receita_id'::uuid, :'qa_centro_custo_id'::uuid);
select public.finance_configure_biblioteca_multas(:'qa_conta_receita_id'::uuid, :'qa_centro_custo_id'::uuid);
do $$
declare v_denied boolean := false;
begin
  begin
    perform public.biblioteca_registrar_pagamento_parcial_multa(
      current_setting('test.qa_fine_id')::uuid, 5.01, 'pix', 'b3c8291a-11c7-495c-8a46-e3c6a334ec49'::uuid);
  exception when check_violation then v_denied := true;
  end;
  if not v_denied then raise exception 'pagamento acima do saldo da multa foi aceito'; end if;
end;
$$;
select public.biblioteca_registrar_pagamento_parcial_multa(
  current_setting('test.qa_fine_id')::uuid, 2, 'pix', 'b3c8291a-11c7-495c-8a46-e3c6a334ec49'::uuid);
select public.biblioteca_registrar_pagamento_parcial_multa(
  current_setting('test.qa_fine_id')::uuid, 2, 'pix', 'b3c8291a-11c7-495c-8a46-e3c6a334ec49'::uuid);
do $$
begin
  if (select count(*) from public.biblioteca_multa_pagamentos where multa_id = current_setting('test.qa_fine_id')::uuid) <> 1
    or (select status from public.biblioteca_multas where id = current_setting('test.qa_fine_id')::uuid) <> 'pendente' then
    raise exception 'parcela parcial não preservou saldo ou idempotência';
  end if;
end;
$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'biblioteca_user_id', true);
do $$
declare v_report record;
begin
  select * into v_report from public.library_report_financial_summary(current_date, current_date, null, null);
  if v_report.valor_multas_pendentes <> 3 or v_report.recebimentos <> 1 or v_report.valor_recebido <> 2 then
    raise exception 'relatório não separou saldo pendente e parcela recebida (% / % / %)',
      v_report.valor_multas_pendentes, v_report.recebimentos, v_report.valor_recebido;
  end if;
end;
$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'financeiro_user_id', true);
select public.biblioteca_registrar_pagamento_parcial_multa(
  current_setting('test.qa_fine_id')::uuid, 3, 'dinheiro', 'bf3ab0bd-6d5e-4c10-883a-227a9a158ce8'::uuid);
select public.biblioteca_registrar_pagamento_multa(current_setting('test.qa_fine_id')::uuid, 'pix');
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'leitura_user_id', true);
do $$
begin
  if (select count(*) from public.biblioteca_multa_pagamentos where multa_id = current_setting('test.qa_fine_id')::uuid) <> 2 then
    raise exception 'leitor não consultou o histórico das próprias parcelas';
  end if;
end;
$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'livraria_user_id', true);
do $$
begin
  if exists (select 1 from public.biblioteca_multa_pagamentos) then
    raise exception 'perfil Livraria acessou parcelas de multas da Biblioteca';
  end if;
end;
$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'financeiro_user_id', true);
insert into public.movimentos_financeiros (tipo, categoria, descricao, valor, data, lancado_por)
values ('entrada', 'qa_manual', 'Lançamento manual QA', 1, current_date, auth.uid()) returning id::text as qa_manual_movement_id \gset
select set_config('test.qa_manual_movement_id', :'qa_manual_movement_id', true);
do $$
begin
  begin
    insert into public.movimentos_financeiros (
      tipo, categoria, descricao, valor, data, lancado_por,
      origem_modulo, origem_tipo, origem_id
    ) values (
      'entrada', 'qa_forged_origin', 'Origem forjada QA', 1, current_date, auth.uid(),
      'biblioteca', 'pagamento_multa_biblioteca', gen_random_uuid()
    );
  exception when insufficient_privilege then
    return;
  end;
  raise exception 'Financeiro conseguiu inserir manualmente uma origem de módulo';
end;
$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'livraria_user_id', true);
select (public.store_create_product('QA venda mapeada', null, null, null, 1, 2, null, 12.50, null)).id::text as future_mapped_product_id \gset
select (public.store_register_movement(:'future_mapped_product_id'::uuid, null, 'venda', 1, null, null, 'pix', 'pago', null)).id::text as future_mapped_movement_id \gset
select set_config('test.future_mapped_movement_id', :'future_mapped_movement_id', true);
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'financeiro_user_id', true);
do $$
declare
  v_original_description text;
begin
  select descricao into v_original_description
    from public.movimentos_financeiros
    where origem_modulo = 'livraria'
      and origem_tipo = 'movimento_livraria'
      and origem_id = current_setting('test.paid_movement_id')::uuid;
  if not found then raise exception 'Financeiro não consultou a origem integrada esperada'; end if;

  update public.movimentos_financeiros
  set descricao = 'Origem alterada indevidamente'
  where origem_modulo = 'livraria'
    and origem_tipo = 'movimento_livraria'
    and origem_id = current_setting('test.paid_movement_id')::uuid;
  delete from public.movimentos_financeiros
  where origem_modulo = 'livraria'
    and origem_tipo = 'movimento_livraria'
    and origem_id = current_setting('test.paid_movement_id')::uuid;
  if not exists (
    select 1 from public.movimentos_financeiros
    where origem_modulo = 'livraria'
      and origem_tipo = 'movimento_livraria'
      and origem_id = current_setting('test.paid_movement_id')::uuid
      and descricao is not distinct from v_original_description
  ) then
    raise exception 'Financeiro alterou ou removeu lançamento mantido pela Livraria';
  end if;

  if not exists (
    select 1 from public.movimentos_financeiros
    where origem_modulo = 'livraria' and origem_tipo = 'movimento_livraria'
      and origem_id = current_setting('test.paid_movement_id')::uuid
      and categoria = 'venda_livraria' and valor = 12.50
  ) then
    raise exception 'perfil financeiro não acessou o lançamento conciliado';
  end if;
  if (select count(*) from public.movimentos_financeiros
      where origem_modulo = 'livraria' and origem_tipo = 'movimento_livraria'
        and origem_id = current_setting('test.pending_movement_id')::uuid) <> 1 then
    raise exception 'recebimento pendente não gerou lançamento único';
  end if;
  if exists (
    select 1 from public.movimentos_financeiros
    where origem_modulo = 'livraria' and origem_tipo = 'movimento_livraria'
      and (conta_id is distinct from current_setting('test.qa_conta_receita_id')::uuid or centro_custo_id is distinct from current_setting('test.qa_centro_custo_id')::uuid)
  ) then
    raise exception 'mapeamento da Livraria não foi aplicado aos lançamentos de origem';
  end if;
  if not exists (
    select 1 from public.movimentos_financeiros
    where origem_id = current_setting('test.future_mapped_movement_id')::uuid
      and conta_id = current_setting('test.qa_conta_receita_id')::uuid
      and centro_custo_id = current_setting('test.qa_centro_custo_id')::uuid
  ) then
    raise exception 'mapeamento financeiro não foi aplicado a nova venda paga';
  end if;
  if (select count(*) from public.biblioteca_multa_pagamentos where multa_id = current_setting('test.qa_fine_id')::uuid) <> 2
    or (select sum(valor) from public.biblioteca_multa_pagamentos where multa_id = current_setting('test.qa_fine_id')::uuid) <> 5
    or (select count(*) from public.movimentos_financeiros where origem_modulo = 'biblioteca' and origem_tipo = 'pagamento_multa_biblioteca'
      and origem_id in (select id from public.biblioteca_multa_pagamentos where multa_id = current_setting('test.qa_fine_id')::uuid)) <> 2 then
    raise exception 'pagamentos parciais da multa não foram conciliados exatamente por parcela';
  end if;
  if exists (
    select 1 from public.movimentos_financeiros
    where id = current_setting('test.qa_manual_movement_id')::uuid and conta_id is not null
  ) then
    raise exception 'mapeamento da Livraria alterou lançamento manual sem origem';
  end if;
end;
$$;

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'biblioteca_user_id', true);
do $$
declare
  v_report record;
begin
  select * into v_report
  from public.library_report_financial_summary(current_date, current_date, null, null);
  if v_report.multas_geradas < 1 or v_report.valor_multas_geradas < 5 then
    raise exception 'relatório financeiro não incluiu a multa gerada no período';
  end if;
  if v_report.recebimentos < 1 or v_report.valor_recebido < 5 then
    raise exception 'relatório financeiro não conciliou o recebimento no razão';
  end if;
end;
$$;

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'livraria_user_id', true);
do $$
declare
  v_denied boolean := false;
begin
  begin
    perform * from public.library_report_financial_summary(current_date, current_date, null, null);
  exception when insufficient_privilege then
    v_denied := true;
  end;
  if not v_denied then raise exception 'perfil Livraria consultou relatório financeiro da Biblioteca'; end if;
end;
$$;

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'biblioteca_user_id', true);
select localizacao.id::text as qa_inventory_location_id
from public.exemplares exemplar
join public.biblioteca_localizacoes localizacao on localizacao.id = exemplar.localizacao_id
where exemplar.codigo = 'QA-BIB-001' \gset
select livro.assunto_principal_id::text as qa_inventory_subject_id
from public.exemplares exemplar
join public.obras obra on obra.id = exemplar.obra_id
join public.catalogo_livros livro on livro.id = obra.livro_id
where exemplar.codigo = 'QA-BIB-001' \gset
select set_config('test.qa_inventory_location_id', :'qa_inventory_location_id', true);
select set_config('test.qa_inventory_subject_id', :'qa_inventory_subject_id', true);
select public.biblioteca_inventario_iniciar(
  'Inventário QA filtrado', 'Validação de filtros',
  :'qa_inventory_location_id'::uuid, :'qa_inventory_subject_id'::uuid, 'emprestado'
)::text as qa_filtered_inventory_id \gset
select set_config('test.qa_filtered_inventory_id', :'qa_filtered_inventory_id', true);
do $$
begin
  if not exists (
    select 1 from public.biblioteca_inventarios
    where id = current_setting('test.qa_filtered_inventory_id')::uuid
      and localizacao_id = current_setting('test.qa_inventory_location_id')::uuid
      and assunto_id = current_setting('test.qa_inventory_subject_id')::uuid
      and situacao_exemplar = 'emprestado'
  ) then
    raise exception 'inventário não persistiu filtros de localização e assunto';
  end if;
  if (select total_snapshot from public.biblioteca_inventarios where id = current_setting('test.qa_filtered_inventory_id')::uuid) <> (
    select count(*) from public.exemplares exemplar
    join public.obras obra on obra.id = exemplar.obra_id
    join public.catalogo_livros livro on livro.id = obra.livro_id
    where exemplar.localizacao_id = current_setting('test.qa_inventory_location_id')::uuid
      and livro.assunto_principal_id = current_setting('test.qa_inventory_subject_id')::uuid
      and exemplar.situacao = 'emprestado'
  ) then
    raise exception 'snapshot filtrado tem quantidade diferente dos exemplares elegíveis';
  end if;
end;
$$;
select public.biblioteca_inventario_iniciar('Inventário QA', 'Validação automatizada')::text as qa_inventory_id \gset
select set_config('test.qa_inventory_id', :'qa_inventory_id', true);
select public.biblioteca_inventario_registrar_codigo(:'qa_inventory_id'::uuid, 'QA-BIB-001');
select public.biblioteca_inventario_registrar_codigo(:'qa_inventory_id'::uuid, 'QA-CODIGO-EXTRA');
select public.biblioteca_inventario_registrar_codigo(:'qa_inventory_id'::uuid, 'QA-CODIGO-EXTRA');
do $$
declare v_result jsonb;
begin
  v_result := public.biblioteca_inventario_registrar_lista_codigos(
    current_setting('test.qa_inventory_id')::uuid,
    array['QA-BIB-001', 'QA-LOTE-EXTRA', 'QA-LOTE-EXTRA']
  );
  if v_result <> '{"localizados": 1, "extras": 1, "duplicados": 1}'::jsonb then
    raise exception 'importação em lote devolveu contagens inesperadas: %', v_result;
  end if;
  if (select count(*) from public.biblioteca_inventario_itens where inventario_id = current_setting('test.qa_inventory_id')::uuid and codigo = 'QA-LOTE-EXTRA') <> 1 then
    raise exception 'importação em lote duplicou código extra';
  end if;
end;
$$;
do $$
begin
  if (select resultado from public.biblioteca_inventario_itens where inventario_id = current_setting('test.qa_inventory_id')::uuid and codigo = 'QA-BIB-001') <> 'localizado' then
    raise exception 'leitura de exemplar conhecido não foi registrada';
  end if;
  if (select resultado from public.biblioteca_inventario_itens where inventario_id = current_setting('test.qa_inventory_id')::uuid and codigo = 'QA-CODIGO-EXTRA') <> 'extra' then
    raise exception 'código fora do snapshot não foi preservado como extra';
  end if;
  if (select count(*) from public.biblioteca_inventario_itens where inventario_id = current_setting('test.qa_inventory_id')::uuid and codigo = 'QA-CODIGO-EXTRA') <> 1 then
    raise exception 'repetição da leitura criou registro extra duplicado';
  end if;
end;
$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'livraria_user_id', true);
do $$
declare v_denied boolean := false;
begin
  if not exists (select 1 from public.catalogo_idiomas where nome = 'Português') then
    raise exception 'perfil Livraria não consegue consultar idiomas';
  end if;
  begin
    perform public.biblioteca_inventario_registrar_codigo(current_setting('test.qa_inventory_id')::uuid, 'QA-BIB-001');
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'perfil Livraria alterou inventário da Biblioteca'; end if;
  v_denied := false;
  begin
    perform public.biblioteca_inventario_registrar_lista_codigos(current_setting('test.qa_inventory_id')::uuid, array['QA-BIB-001']);
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'perfil Livraria importou códigos no inventário da Biblioteca'; end if;
end;
$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'biblioteca_user_id', true);
select public.biblioteca_inventario_encerrar(current_setting('test.qa_inventory_id')::uuid);
do $$
begin
  if (select estado from public.biblioteca_inventarios where id = current_setting('test.qa_inventory_id')::uuid) <> 'concluido' then
    raise exception 'inventário não foi encerrado';
  end if;
  if (select resultado from public.biblioteca_inventario_itens where inventario_id = current_setting('test.qa_inventory_id')::uuid and codigo = 'QA-BIB-001') <> 'localizado' then
    raise exception 'exemplar localizado perdeu seu resultado';
  end if;
  if exists (select 1 from public.exemplares where codigo = 'QA-BIB-001' and situacao = 'perdido') then
    raise exception 'inventário alterou automaticamente a situação do exemplar';
  end if;
  if (select count(*) from public.biblioteca_inventario_itens where inventario_id = current_setting('test.qa_inventory_id')::uuid and resultado = 'nao_localizado') = 0 then
    raise exception 'itens pendentes não foram classificados para revisão';
  end if;
end;
$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'biblioteca_user_id', true);
do $$
begin
  if exists (select 1 from public.catalogo_livros where nullif(btrim(autor), '') is not null and autor_principal_id is null) then
    raise exception 'autor legado não foi conciliado com autoridade normalizada';
  end if;
  if exists (select 1 from public.exemplares where nullif(btrim(localizacao), '') is not null and localizacao_id is null) then
    raise exception 'localização legada não foi conciliada com cadastro normalizado';
  end if;
end;
$$;
insert into public.catalogo_autores (nome) values ('QA Autor Normalizado');
select id::text as qa_author_primary from public.catalogo_autores where nome = 'QA Autor Normalizado' \gset
insert into public.catalogo_autores (nome) values ('QA Coautora Normalizada') returning id::text as qa_author_secondary \gset
select obra.id::text as qa_work_id from public.obras obra join public.exemplares exemplar on exemplar.obra_id = obra.id where exemplar.codigo = 'QA-BIB-001' \gset
select set_config('test.qa_work_id', :'qa_work_id', true);
select set_config('test.qa_author_primary', :'qa_author_primary', true);
insert into public.catalogo_colecoes (nome) values ('QA Coleção') returning id::text as qa_collection_id \gset
insert into public.catalogo_series (nome) values ('QA Série Bibliográfica') returning id::text as qa_series_id \gset
select set_config('test.qa_series_id', :'qa_series_id', true);
select id::text as qa_material_type_id from public.catalogo_tipos_materiais where nome = 'Livro' \gset
select id::text as qa_language_id from public.catalogo_idiomas where nome = 'Português' \gset
select set_config('test.qa_language_id', :'qa_language_id', true);
select public.library_set_work_catalog_metadata(:'qa_work_id'::uuid, array[:'qa_author_primary'::uuid, :'qa_author_secondary'::uuid], null, null, :'qa_material_type_id'::uuid, :'qa_collection_id'::uuid, :'qa_language_id'::uuid, :'qa_series_id'::uuid);
select public.library_set_work_publication_details(:'qa_work_id'::uuid, '2ª edição', 1984, '256 páginas; 21 cm', '133.9', 'K18 e.2');
insert into public.catalogo_locais_publicacao (nome) values ('Porto Alegre QA') returning id::text as qa_publication_place_id \gset
select public.library_set_work_publication_place(:'qa_work_id'::uuid, :'qa_publication_place_id'::uuid);
do $$
begin
  if not exists (
    select 1 from public.catalogo_livros book join public.obras work on work.livro_id = book.id
    where work.id = current_setting('test.qa_work_id')::uuid
      and book.edicao = '2ª edição' and book.ano_publicacao = 1984
      and book.descricao_fisica = '256 páginas; 21 cm' and book.classificacao = '133.9' and book.numero_chamada = 'K18 e.2' and book.local_publicacao = 'Porto Alegre QA'
      and book.local_publicacao_id = (select place.id from public.catalogo_locais_publicacao place where place.nome_normalizado = 'porto alegre qa')
  ) then raise exception 'dados editoriais não foram preservados no catálogo compartilhado'; end if;
  begin
    perform public.library_set_work_publication_details(current_setting('test.qa_work_id')::uuid, 'Edição inválida', 999, 'Descrição');
    raise exception 'ano de publicação inválido foi aceito';
  exception when sqlstate '22023' then null;
  end;
  if not exists (select 1 from public.catalogo_livros book join public.obras work on work.livro_id = book.id where work.id = current_setting('test.qa_work_id')::uuid and book.ano_publicacao = 1984) then
    raise exception 'validação inválida alterou dados editoriais existentes';
  end if;
end;
$$;
insert into public.catalogo_marcadores (nome, url) values ('QA Marcador público', 'https://example.org/qa') returning id::text as qa_marker_id \gset
select set_config('test.qa_marker_id', :'qa_marker_id', true);
select public.library_set_work_markers(:'qa_work_id'::uuid, array[:'qa_marker_id'::uuid]);
insert into public.catalogo_campos_personalizados (nome, tipo, exibir_no_opac)
values ('QA Campo público', 'texto', true) returning id::text as qa_custom_field_id \gset
select set_config('test.qa_custom_field_id', :'qa_custom_field_id', true);
update public.catalogo_livros
set atualizado_em = '2000-01-01T00:00:00Z'
where id = (select livro_id from public.obras where id = current_setting('test.qa_work_id')::uuid);
select public.library_set_work_custom_fields(:'qa_work_id'::uuid, jsonb_build_object(:'qa_custom_field_id', 'Acervo catalogado QA'));
do $$
begin
  if (select atualizado_em from public.catalogo_livros
      where id = (select livro_id from public.obras where id = current_setting('test.qa_work_id')::uuid)) <= '2000-01-01T00:00:00Z'::timestamptz then
    raise exception 'alteração de campo público não avançou o datestamp do OAI-PMH';
  end if;
end;
$$;
select public.library_import_catalog_csv(jsonb_build_array(jsonb_build_object(
  'titulo', 'QA Importação com campos personalizados', 'autor', 'Equipe QA GEEF', 'isbn', '9780000000197',
  'edicao', 'Edição CSV QA', 'ano_publicacao', 2004, 'descricao_fisica', '144 páginas; 20 cm', 'local_publicacao', 'Rio de Janeiro QA', 'classificacao', '133.9', 'numero_chamada', 'K18 e.2',
  'campos_personalizados', jsonb_build_object('QA Campo público', 'Valor importado QA')
)))::text as qa_custom_csv_import \gset
select public.library_import_catalog_csv(jsonb_build_array(jsonb_build_object(
  'titulo', 'QA Importação com campos personalizados', 'autor', 'Equipe QA GEEF', 'isbn', '9780000000197',
  'edicao', 'Edição que não deve sobrescrever', 'ano_publicacao', 2010, 'descricao_fisica', 'Outra descrição', 'local_publicacao', 'Outro local QA', 'classificacao', '999', 'numero_chamada', 'X1',
  'campos_personalizados', jsonb_build_object('QA Campo público', 'Valor que não deve sobrescrever')
)))::text as qa_custom_csv_repeat \gset
select set_config('test.qa_custom_csv_import', :'qa_custom_csv_import', true);
select set_config('test.qa_custom_csv_repeat', :'qa_custom_csv_repeat', true);
do $$
begin
  begin
    perform public.library_import_catalog_csv(jsonb_build_array(jsonb_build_object(
      'titulo', 'QA Ano Editorial Inválido', 'autor', 'Equipe QA GEEF', 'isbn', '9780000000198', 'ano_publicacao', 999
    )));
    raise exception 'RPC CSV aceitou ano editorial inválido';
  exception when check_violation then null;
  end;
  if exists (select 1 from public.catalogo_livros where isbn = '9780000000198') then
    raise exception 'ano editorial inválido deixou obra parcialmente importada';
  end if;
end;
$$;
do $$
begin
  if (select count(*) from public.catalogo_livro_autores where livro_id = (select livro_id from public.obras where id = current_setting('test.qa_work_id')::uuid) and papel = 'autor') <> 2 then
    raise exception 'autores escolhidos não foram associados à obra';
  end if;
  if (select autor.id from public.catalogo_livros livro join public.obras obra on obra.livro_id = livro.id join public.catalogo_autores autor on autor.id = livro.autor_principal_id where obra.id = current_setting('test.qa_work_id')::uuid) <> current_setting('test.qa_author_primary')::uuid then
    raise exception 'autor principal não foi sincronizado';
  end if;
  if not exists (select 1 from public.catalogo_livros livro join public.obras obra on obra.livro_id = livro.id where obra.id = current_setting('test.qa_work_id')::uuid and livro.tipo_material = 'Livro' and livro.colecao = 'QA Coleção') then
    raise exception 'tipo de material ou coleção não foi sincronizado';
  end if;
  if not exists (select 1 from public.catalogo_livros livro join public.obras obra on obra.livro_id = livro.id where obra.id = current_setting('test.qa_work_id')::uuid and livro.idioma = 'Português' and livro.idioma_id = current_setting('test.qa_language_id')::uuid) then
    raise exception 'idioma normalizado não foi associado à obra';
  end if;
  if not exists (select 1 from public.catalogo_livros livro join public.obras obra on obra.livro_id = livro.id where obra.id = current_setting('test.qa_work_id')::uuid and livro.serie = 'QA Série Bibliográfica' and livro.serie_id = current_setting('test.qa_series_id')::uuid) then
    raise exception 'série normalizada não foi associada à obra';
  end if;
  if not exists (select 1 from public.library_report_breakdown('tipo_material', null, null) where label = 'Livro' and obras > 0 and exemplares > 0) then
    raise exception 'agregação por tipo de material não foi calculada';
  end if;
  if (select count(*) from public.library_report_monthly_trend()) <> 12 then
    raise exception 'tendência sem período não retornou 12 meses';
  end if;
  if (select count(*) from public.library_report_monthly_trend((current_date - interval '2 months')::date, current_date, null, null)) <> 3 then
    raise exception 'tendência não respeitou o período mensal informado';
  end if;
  if not exists (
    select 1 from public.library_report_association_breakdown(current_date, current_date, null, null)
    where grupo = 'Dentro da vigência cadastrada' and emprestimos > 0 and pessoas > 0
  ) then
    raise exception 'relatório de circulação não identificou associação vigente na retirada';
  end if;
  if (select count(*) from public.library_report_association_breakdown(current_date, current_date, null, null)) <> 3 then
    raise exception 'relatório por associação não preservou os três grupos históricos';
  end if;
  begin
    perform * from public.library_report_association_breakdown(current_date, current_date - 1, null, null);
    raise exception 'relatório por associação aceitou período invertido';
  exception when sqlstate '22023' then
    null;
  end;
  begin
    perform * from public.library_report_breakdown('service_role', null, null);
    raise exception 'agregação aceitou dimensão não permitida';
  exception when sqlstate '22023' then
    null;
  end;
  begin
    perform * from public.library_report_monthly_trend((current_date - interval '10 years')::date, current_date, null, null);
    raise exception 'tendência aceitou mais de 60 meses';
  exception when sqlstate '22023' then
    null;
  end;
end;
$$;
do $$
begin
  if not exists (
    select 1 from public.catalogo_livro_marcadores relation
    join public.catalogo_livros book on book.id = relation.livro_id
    join public.catalogo_marcadores marker on marker.id = relation.marcador_id
    where book.id = (select livro_id from public.obras where id = current_setting('test.qa_work_id')::uuid)
      and marker.nome = 'QA Marcador público' and marker.url = 'https://example.org/qa'
  ) then raise exception 'marcador não foi vinculado à obra'; end if;
  if not exists (
    select 1 from public.catalogo_livro_campos_personalizados value
    join public.obras work on work.livro_id = value.livro_id
    where work.id = current_setting('test.qa_work_id')::uuid
      and value.campo_id = current_setting('test.qa_custom_field_id')::uuid
      and value.valor = 'Acervo catalogado QA'
  ) then raise exception 'campo personalizado não foi salvo para a obra'; end if;
  begin
    perform public.library_set_work_custom_fields(current_setting('test.qa_work_id')::uuid,
      jsonb_build_object(current_setting('test.qa_custom_field_id'), repeat('x', 501)));
    raise exception 'campo de texto aceitou mais de 500 caracteres';
  exception when check_violation then null;
  end;
  if not exists (select 1 from public.catalogo_livro_campos_personalizados where campo_id = current_setting('test.qa_custom_field_id')::uuid and valor = 'Acervo catalogado QA') then
    raise exception 'valor original foi perdido após rejeitar valor inválido';
  end if;
  if current_setting('test.qa_custom_csv_import')::jsonb->>'created' <> '1'
    or current_setting('test.qa_custom_csv_repeat')::jsonb->>'skipped_existing' <> '1' then
    raise exception 'importação personalizada não manteve inclusão sem sobrescrita';
  end if;
  if not exists (
    select 1 from public.catalogo_livro_campos_personalizados field_value
    join public.catalogo_livros book on book.id = field_value.livro_id
    where book.isbn = '9780000000197' and field_value.campo_id = current_setting('test.qa_custom_field_id')::uuid
      and field_value.valor = 'Valor importado QA'
  ) then raise exception 'importação não gravou campo personalizado'; end if;
  if not exists (
    select 1 from public.catalogo_livros book
    where book.isbn = '9780000000197' and book.edicao = 'Edição CSV QA'
      and book.ano_publicacao = 2004 and book.descricao_fisica = '144 páginas; 20 cm'
      and book.local_publicacao = 'Rio de Janeiro QA' and book.classificacao = '133.9' and book.numero_chamada = 'K18 e.2'
  ) then raise exception 'importação CSV não gravou os dados editoriais'; end if;
end;
$$;
select associacao.id::text as qa_report_association_id
from public.biblioteca_listar_associacoes_v2(null) associacao
where associacao.pessoa_id = (
  select emprestimo.pessoa_id from public.emprestimos emprestimo
  join public.exemplares exemplar on exemplar.id = emprestimo.exemplar_id
  where exemplar.codigo = 'QA-BIB-001' and emprestimo.data_retirada = current_date
  limit 1
)
  and associacao.status = 'ativo'
  and associacao.inicio_em <= current_date
  and (associacao.fim_em is null or associacao.fim_em >= current_date)
order by associacao.id
limit 1 \gset
select set_config('test.qa_report_association_id', :'qa_report_association_id', true);
select public.biblioteca_atualizar_associacao_status(:'qa_report_association_id'::uuid, 'suspenso', null);
do $$
begin
  if not exists (
    select 1 from public.library_report_association_breakdown(current_date, current_date, null, null)
    where grupo = 'Fora da vigência cadastrada' and emprestimos > 0
  ) then raise exception 'relatório não aplicou o estado suspenso na retirada'; end if;
end;
$$;
reset role;
set local role anon;
do $$
begin
  if not exists (
    select 1 from public.catalogo_livro_marcadores relation
    join public.catalogo_marcadores marker on marker.id = relation.marcador_id
    where relation.marcador_id = current_setting('test.qa_marker_id')::uuid and marker.nome = 'QA Marcador público'
  ) then raise exception 'catálogo público não leu marcador ativo de obra pública'; end if;
  if not exists (
    select 1 from public.catalogo_livro_campos_personalizados value
    where value.campo_id = current_setting('test.qa_custom_field_id')::uuid
      and value.valor = 'Acervo catalogado QA'
  ) then raise exception 'catálogo público não leu campo personalizado público'; end if;
  if not exists (
    select 1 from public.catalogo_livros livro
    where livro.id in (select public.biblioteca_buscar_catalogo_avancada('Acervo catalogado QA'))
  ) then raise exception 'busca OPAC não encontra valor de campo personalizado público'; end if;
  if not exists (
    select 1 from public.catalogo_livros livro
    where livro.id in (select public.biblioteca_buscar_catalogo_publico('Português'))
      and livro.idioma = 'Português'
      and livro.serie = 'QA Série Bibliográfica'
  ) then raise exception 'a busca pública não encontra obra pelo idioma'; end if;
  if not exists (
    select 1 from public.catalogo_livros book join public.obras work on work.livro_id = book.id
    where work.id = current_setting('test.qa_work_id')::uuid and book.edicao = '2ª edição'
      and book.ano_publicacao = 1984 and book.descricao_fisica = '256 páginas; 21 cm'
      and book.classificacao = '133.9' and book.numero_chamada = 'K18 e.2'
      and book.local_publicacao = 'Porto Alegre QA'
  ) then raise exception 'dados editoriais não estão disponíveis para o OPAC público'; end if;
end;
$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'livraria_user_id', true);
do $$
declare v_denied boolean := false;
begin
  begin
    insert into public.catalogo_marcadores (nome) values ('QA Marcador negado Livraria');
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'perfil Livraria criou marcador bibliográfico'; end if;
  v_denied := false;
  begin
    perform public.library_set_work_markers(current_setting('test.qa_work_id')::uuid, '{}'::uuid[]);
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'perfil Livraria alterou marcadores de obra'; end if;
  v_denied := false;
  begin
    perform public.library_set_work_custom_fields(current_setting('test.qa_work_id')::uuid, '{}'::jsonb);
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'perfil Livraria alterou campos bibliográficos personalizados'; end if;
  v_denied := false;
  begin
    perform public.library_set_work_publication_details(current_setting('test.qa_work_id')::uuid, 'Edição', 2000, 'Descrição');
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'perfil Livraria alterou dados editoriais da Biblioteca'; end if;
  v_denied := false;
  begin
    update public.catalogo_livros set edicao = 'Tentativa direta Livraria'
    where id = (select livro_id from public.obras where id = current_setting('test.qa_work_id')::uuid);
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'perfil Livraria alterou dados editoriais por escrita direta'; end if;
  v_denied := false;
  begin
    update public.catalogo_livros set classificacao = '999', numero_chamada = 'X1'
    where id = (select livro_id from public.obras where id = current_setting('test.qa_work_id')::uuid);
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'perfil Livraria alterou classificação ou número de chamada'; end if;
  v_denied := false;
  begin
    perform public.library_set_work_publication_place(current_setting('test.qa_work_id')::uuid, null);
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'perfil Livraria alterou local de publicação pela RPC'; end if;
  v_denied := false;
  begin
    update public.catalogo_livros set local_publicacao = 'Tentativa direta Livraria'
    where id = (select livro_id from public.obras where id = current_setting('test.qa_work_id')::uuid);
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'perfil Livraria alterou local de publicação diretamente'; end if;
  if not exists (select 1 from public.catalogo_locais_publicacao where nome_normalizado = 'porto alegre qa') then
    raise exception 'perfil Livraria não consegue consultar locais de publicação';
  end if;
end;
$$;
do $$
declare v_denied boolean := false;
begin
  if not exists (select 1 from public.catalogo_series where nome = 'QA Série Bibliográfica') then
    raise exception 'perfil Livraria não consegue consultar séries';
  end if;
  begin
    insert into public.catalogo_autores (nome) values ('QA Autor Negado Livraria');
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'perfil Livraria alterou autoridade de catálogo'; end if;
  v_denied := false;
  begin
    insert into public.biblioteca_fornecedores (nome) values ('QA Fornecedor Negado Livraria');
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'perfil Livraria criou fornecedor da Biblioteca'; end if;
  v_denied := false;
  begin
    insert into public.catalogo_idiomas (nome) values ('QA Idioma Negado Livraria');
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'perfil Livraria alterou idiomas do catálogo'; end if;
  v_denied := false;
  begin
    insert into public.catalogo_series (nome) values ('QA Série Negada Livraria');
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'perfil Livraria alterou séries do catálogo'; end if;
  v_denied := false;
  begin
    perform * from public.library_report_breakdown('tipo_material', null, null);
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'perfil Livraria executou agregação da Biblioteca'; end if;
  v_denied := false;
  begin
    perform * from public.library_report_monthly_trend();
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'perfil Livraria executou tendência da Biblioteca'; end if;
  v_denied := false;
  begin
    perform * from public.library_report_association_breakdown();
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'perfil Livraria executou cruzamento de circulação e associação da Biblioteca'; end if;
end;
$$;
do $$
declare v_denied boolean := false;
begin
  begin
    perform public.library_set_work_catalog_metadata('00000000-0000-4000-8000-000000000001'::uuid, '{}', null, null, null, null);
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'perfil Livraria alterou autores da obra'; end if;
end;
$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'biblioteca_user_id', true);
select public.biblioteca_seriado_criar_assinatura(:'qa_catalog_book_id'::uuid, current_date, 'mensal', 'Fornecedor QA', 1::smallint, current_date + 75, 'Fixture automatizada')::text as qa_serial_subscription_id \gset
select set_config('qa.serial_subscription_id', :'qa_serial_subscription_id', true);
select public.biblioteca_seriado_criar_assinatura(:'qa_catalog_book_id'::uuid, date '2027-01-31', 'mensal', 'Fornecedor QA', 1::smallint, date '2027-03-31', 'Fixture fim de mês')::text as qa_serial_month_end_id \gset
select set_config('qa.serial_month_end_id', :'qa_serial_month_end_id', true);
select public.biblioteca_seriado_gerar_previsoes(:'qa_serial_subscription_id'::uuid, current_date + 75) as qa_serial_idempotent_count \gset
select set_config('qa.serial_idempotent_count', :'qa_serial_idempotent_count', true);
select id::text as qa_serial_issue_id from public.biblioteca_fasciculos_seriados where assinatura_id = :'qa_serial_subscription_id'::uuid and previsto_para = current_date order by criado_em limit 1 \gset
select set_config('qa.serial_issue_id', :'qa_serial_issue_id', true);
select id::text as qa_serial_cancel_issue_id from public.biblioteca_fasciculos_seriados where assinatura_id = :'qa_serial_month_end_id'::uuid and previsto_para = date '2027-02-28' \gset
select set_config('qa.serial_cancel_issue_id', :'qa_serial_cancel_issue_id', true);
select public.biblioteca_seriado_receber_fasciculo(:'qa_serial_issue_id'::uuid, 'QA-SERIAL-001', 'QA Periódicos', '1', '1', 'Recebido pelo teste SQL')::text as qa_serial_copy_id \gset
select set_config('qa.serial_copy_id', :'qa_serial_copy_id', true);
select public.biblioteca_seriado_cancelar_fasciculo(:'qa_serial_cancel_issue_id'::uuid, 'Edição não publicada; previsão cancelada') as qa_serial_cancelled \gset
select public.biblioteca_seriado_encerrar_assinatura(:'qa_serial_month_end_id'::uuid, 'Contrato não renovado') as qa_serial_closed \gset
select public.biblioteca_seriado_atualizar_assinatura(:'qa_serial_subscription_id'::uuid, 'Fornecedor Atualizado', current_date + 75, 'mensal', 1::smallint, 'Atualização de fornecedor') as qa_serial_updated \gset
do $$
declare v_count integer; v_denied boolean := false;
begin
  select count(*) into v_count from public.biblioteca_fasciculos_seriados where assinatura_id = current_setting('qa.serial_subscription_id')::uuid;
  if v_count < 2 then raise exception 'assinatura não gerou a série de fascículos previstos'; end if;
  if not exists (select 1 from public.biblioteca_assinaturas_seriados assinatura join public.biblioteca_fornecedores supplier on supplier.id = assinatura.fornecedor_id where assinatura.id = current_setting('qa.serial_subscription_id')::uuid and assinatura.fornecedor = supplier.nome and supplier.nome = 'Fornecedor Atualizado') then raise exception 'assinatura não sincronizou fornecedor normalizado'; end if;
  if (select count(*) from public.exemplares where codigo = 'QA-SERIAL-001') <> 1 then raise exception 'recebimento não criou exatamente um exemplar'; end if;
  if (select count(*) from public.biblioteca_fasciculos_seriados where id = current_setting('qa.serial_issue_id')::uuid and situacao = 'recebido' and recebido_por = current_setting('request.jwt.claim.sub')::uuid and exemplar_id = current_setting('qa.serial_copy_id')::uuid) <> 1 then raise exception 'recebimento não preservou status, operador e exemplar'; end if;
  if (select count(*) from public.biblioteca_seriado_eventos where realizado_por = current_setting('request.jwt.claim.sub')::uuid) <> 3 then raise exception 'edição, encerramento e cancelamento não deixaram auditoria'; end if;
  if not exists (select 1 from public.biblioteca_seriado_relatorio() where assinatura_id = current_setting('qa.serial_subscription_id')::uuid and fornecedor = 'Fornecedor Atualizado' and recebidos = 1 and previstos = 2) then raise exception 'relatório seriado não refletiu assinatura e fascículos'; end if;
  if not exists (select 1 from public.biblioteca_seriado_desempenho_fornecedor() where fornecedor = 'Fornecedor Atualizado' and assinaturas = 1 and fasciculos_esperados = 3 and recebidos = 1 and pendentes = 2 and taxa_recebimento = 33.3 and atraso_medio_dias = 0 and atraso_mediano_dias = 0) then raise exception 'desempenho do fornecedor não calculou taxas e atrasos'; end if;
  if not exists (select 1 from public.biblioteca_seriado_desempenho_fornecedor(current_date, current_date) where fornecedor = 'Fornecedor Atualizado' and fasciculos_esperados = 1 and recebidos = 1 and pendentes = 0 and taxa_recebimento = 100) then raise exception 'filtro de datas do relatório seriado não limitou fascículos'; end if;
  begin
    perform public.biblioteca_seriado_receber_fasciculo(current_setting('qa.serial_issue_id')::uuid, 'QA-SERIAL-002', null, null, null, null);
  exception when invalid_parameter_value then v_denied := true;
  end;
  if not v_denied then raise exception 'fascículo recebido foi processado novamente'; end if;
  v_denied := false;
  begin
    perform public.biblioteca_seriado_receber_fasciculo(current_setting('qa.serial_cancel_issue_id')::uuid, 'QA-SERIAL-003', null, null, null, null);
  exception when invalid_parameter_value then v_denied := true;
  end;
  if not v_denied then raise exception 'fascículo cancelado foi recebido'; end if;
  v_denied := false;
  begin
    perform public.biblioteca_seriado_gerar_previsoes(current_setting('qa.serial_month_end_id')::uuid, current_date + 365);
  exception when invalid_parameter_value then v_denied := true;
  end;
  if not v_denied then raise exception 'assinatura encerrada gerou novas previsões'; end if;
end;
$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'livraria_user_id', true);
do $$
declare v_denied boolean := false;
begin
  if current_setting('qa.serial_idempotent_count')::integer <> 0 then raise exception 'geração repetida duplicou previsões existentes'; end if;
  if (select array_agg(previsto_para order by previsto_para) from public.biblioteca_fasciculos_seriados where assinatura_id = current_setting('qa.serial_month_end_id')::uuid) <> array[date '2027-01-31', date '2027-02-28', date '2027-03-31'] then raise exception 'periodicidade mensal não preservou o fim de mês'; end if;
  begin
    perform public.biblioteca_seriado_criar_assinatura(current_setting('qa.catalog_book_id')::uuid, current_date, 'mensal', null, 1::smallint, null, null);
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'perfil Livraria criou assinatura de periódico'; end if;
  if (select count(*) from public.biblioteca_seriado_eventos) <> 0 then raise exception 'perfil Livraria leu auditoria de periódicos'; end if;
  if (select count(*) from public.biblioteca_seriado_desempenho_fornecedor()) <> 0 then raise exception 'perfil Livraria leu desempenho de fornecedores'; end if;
  if (select count(*) from public.biblioteca_seriado_relatorio()) <> 0 then raise exception 'perfil Livraria consultou relatório seriado'; end if;
  if (select count(*) from public.biblioteca_assinaturas_seriados) <> 0 then raise exception 'perfil Livraria leu assinaturas da Biblioteca'; end if;
end;
$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'biblioteca_user_id', true);
select public.library_import_catalog_csv('[{"titulo":"Importação CSV QA","autor":"Equipe QA","editora":"Editora QA","isbn":"9780000000098","categoria":"Teste","sinopse":"Resumo de teste","capa_url":"https://covers.openlibrary.org/b/id/12345-M.jpg","publico":"Geral","tipo_material":"Livro QA","colecao":"Coleção QA","idioma":"Português","serie":"Série QA","autores":[{"nome":"Equipe QA","papel":"autor","ordem":1},{"nome":"Tradutora QA","papel":"tradutor","ordem":2}],"identificadores":[{"tipo":"doi","valor":"10.5555/qa-import-001"}]}]'::jsonb)::text as qa_import_first \gset
select public.library_import_catalog_csv('[{"titulo":"Importação CSV QA","autor":"Equipe QA","isbn":"9780000000098","categoria":"Metadado alterado","capa_url":"https://covers.openlibrary.org/b/id/54321-M.jpg","autores":[{"nome":"Equipe QA","papel":"autor","ordem":1}]}]'::jsonb)::text as qa_import_second \gset
select set_config('qa.import_first', :'qa_import_first', true);
select set_config('qa.import_second', :'qa_import_second', true);
do $$
declare
  v_invalid_payload_rejected boolean := false;
  v_invalid_cover_rejected boolean := false;
begin
  if (current_setting('qa.import_first')::jsonb->>'created')::integer <> 1 then raise exception 'importação não criou obra nova'; end if;
  if (current_setting('qa.import_second')::jsonb->>'created')::integer <> 0 or (current_setting('qa.import_second')::jsonb->>'skipped_existing')::integer <> 1 then raise exception 'reimportação não foi idempotente'; end if;
  if not exists (select 1 from public.catalogo_livros where isbn = '9780000000098' and categoria = 'Teste' and tipo_material = 'Livro QA' and colecao = 'Coleção QA' and idioma = 'Português' and serie = 'Série QA') then raise exception 'importação não preservou os campos bibliográficos complementares'; end if;
  if (select count(*) from public.catalogo_livro_autores relation join public.catalogo_livros book on book.id = relation.livro_id where book.isbn = '9780000000098') <> 2 then raise exception 'importação não preservou múltiplos autores e papéis'; end if;
  if not exists (select 1 from public.catalogo_identificadores identifier join public.catalogo_livros book on book.id = identifier.livro_id where book.isbn = '9780000000098' and identifier.tipo = 'doi' and identifier.valor = '10.5555/qa-import-001') then raise exception 'importação não preservou identificador alternativo'; end if;
  if not exists (select 1 from public.catalogo_livros where isbn = '9780000000098' and editora = 'Editora QA' and sinopse = 'Resumo de teste' and publico = 'Geral') then raise exception 'importação não preservou campos bibliográficos básicos'; end if;
  if not exists (select 1 from public.obras where isbn = '9780000000098' and capa_url = 'https://covers.openlibrary.org/b/id/12345-M.jpg') then raise exception 'importação não preservou capa permitida'; end if;
  begin
    perform public.library_import_catalog_csv(null::jsonb);
  exception when check_violation then v_invalid_payload_rejected := true;
  end;
  if not v_invalid_payload_rejected then raise exception 'importação aceitou payload nulo'; end if;
  begin
    perform public.library_import_catalog_csv('[{"titulo":"Importação capa não permitida QA","autor":"Equipe QA","capa_url":"https://example.org/capa.jpg"}]'::jsonb);
  exception when check_violation then v_invalid_cover_rejected := true;
  end;
  if not v_invalid_cover_rejected then raise exception 'importação aceitou origem de capa não permitida'; end if;
end;
$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'livraria_user_id', true);
do $$
declare v_denied boolean := false;
begin
  begin
    perform public.library_import_catalog_csv('[{"titulo":"Importação negada QA"}]'::jsonb);
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'perfil Livraria executou importação de catálogo da Biblioteca'; end if;
end;
$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'biblioteca_user_id', true);
select public.library_import_exemplars_csv(jsonb_build_array(jsonb_build_object('codigo','QA-IMPORT-COPY-001','titulo',titulo,'autor',autor,'situacao','disponivel','conservacao','Boa','localizacao','Acervo de teste local','origem','compra','fornecedor','Distribuidora QA','numero_pedido','PED-QA-001','data_pedido','2026-12-01','data_recebimento','2026-12-05','numero_fatura','NF-QA-001','data_fatura','2026-12-03','preco_aquisicao',42.50)))::text as qa_copy_first from public.catalogo_livros where id = :'qa_catalog_book_id'::uuid \gset
select public.library_import_exemplars_csv(jsonb_build_array(jsonb_build_object('codigo','QA-IMPORT-COPY-001','titulo',titulo,'autor',autor,'situacao','danificado','conservacao','Revisar','localizacao','Outra estante','origem','doacao','fornecedor','Outro','preco_aquisicao',50)))::text as qa_copy_second from public.catalogo_livros where id = :'qa_catalog_book_id'::uuid \gset
select set_config('qa.copy_first', :'qa_copy_first', true);
select set_config('qa.copy_second', :'qa_copy_second', true);
do $$
begin
  if (current_setting('qa.copy_first')::jsonb->>'created')::integer <> 1 then raise exception 'importação não criou exemplar novo'; end if;
  if (current_setting('qa.copy_second')::jsonb->>'created')::integer <> 0 or (current_setting('qa.copy_second')::jsonb->>'skipped_existing')::integer <> 1 then raise exception 'reimportação não ignorou código existente'; end if;
  if not exists (select 1 from public.exemplares where codigo = 'QA-IMPORT-COPY-001' and situacao = 'disponivel' and conservacao = 'Boa') then raise exception 'reimportação alterou exemplar existente'; end if;
  if not exists (select 1 from public.exemplares copy join public.biblioteca_fornecedores supplier on supplier.id = copy.fornecedor_id where copy.codigo = 'QA-IMPORT-COPY-001' and copy.fornecedor = 'Distribuidora QA' and supplier.nome = copy.fornecedor and copy.numero_pedido = 'PED-QA-001' and copy.data_pedido = '2026-12-01' and copy.data_recebimento = '2026-12-05' and copy.numero_fatura = 'NF-QA-001' and copy.data_fatura = '2026-12-03' and copy.preco_aquisicao = 42.50) then raise exception 'importação não preservou nem normalizou dados de aquisição do exemplar'; end if;
end;
$$;
do $$
declare v_rejected boolean := false;
begin
  begin
    perform public.library_import_exemplars_csv('[{"codigo":"QA-IMPORT-COPY-BAD-STATE","titulo":"Acervo sintético de QA","autor":"Equipe QA GEEF","situacao":"emprestado"}]'::jsonb);
  exception when check_violation then v_rejected := true;
  end;
  if not v_rejected then raise exception 'importação aceitou exemplar emprestado sem vínculo'; end if;
  if exists (select 1 from public.exemplares where codigo = 'QA-IMPORT-COPY-BAD-STATE') then raise exception 'situação inválida deixou exemplar gravado'; end if;
end;
$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'livraria_user_id', true);
do $$
declare v_denied boolean := false;
begin
  begin
    perform public.library_import_exemplars_csv('[{"codigo":"QA-IMPORT-COPY-DENY","titulo":"Acervo sintético de QA","autor":"Equipe QA GEEF"}]'::jsonb);
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'perfil Livraria executou importação de exemplares da Biblioteca'; end if;
  update public.exemplares set fornecedor = 'Tentativa Livraria' where codigo = 'QA-IMPORT-COPY-001';
  if exists (select 1 from public.exemplares where codigo = 'QA-IMPORT-COPY-001' and fornecedor = 'Tentativa Livraria') then
    raise exception 'perfil Livraria alterou dados de aquisição do exemplar';
  end if;
end;
$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'biblioteca_user_id', true);
insert into public.biblioteca_acervo_digital (id, livro_id, titulo, nome_arquivo, storage_path, content_type, tamanho_bytes, sha256_hex, visibilidade, publicado)
values
  ('a0a10000-0000-4000-8000-000000000001', :'qa_catalog_book_id'::uuid, 'PDF interno QA', 'interno.pdf', :'qa_catalog_book_id' || '/interno.pdf', 'application/pdf', 64, repeat('a',64), 'interno', true),
  ('a0a10000-0000-4000-8000-000000000002', :'qa_catalog_book_id'::uuid, 'Anexo público QA', 'publico.rtf', :'qa_catalog_book_id' || '/publico.rtf', 'application/rtf', 64, repeat('b',64), 'publico', true),
  ('a0a10000-0000-4000-8000-000000000003', :'qa_catalog_book_id'::uuid, 'Anexo tipo QA', 'tipo.pdf', :'qa_catalog_book_id' || '/tipo.pdf', 'application/pdf', 64, repeat('e',64), 'associados', true),
  ('a0a10000-0000-4000-8000-000000000004', :'qa_catalog_book_id'::uuid, 'Anexo outro tipo QA', 'outro-tipo.pdf', :'qa_catalog_book_id' || '/outro-tipo.pdf', 'application/pdf', 64, repeat('f',64), 'associados', true),
  ('a0a10000-0000-4000-8000-000000000005', :'qa_catalog_book_id'::uuid, 'Anexo sem tipo QA', 'sem-tipo.pdf', :'qa_catalog_book_id' || '/sem-tipo.pdf', 'application/pdf', 64, repeat('1',64), 'associados', true);
select public.biblioteca_criar_tipo_associacao('QA Anexo Tipo Permitido', 'Tipo sintético para RLS')::text as qa_attachment_type_id \gset
select public.biblioteca_criar_tipo_associacao('QA Anexo Outro Tipo', 'Tipo sintético sem acesso')::text as qa_attachment_other_type_id \gset
select set_config('test.qa_attachment_other_type_id', :'qa_attachment_other_type_id', true);
select public.biblioteca_atualizar_tipo_associacao(:'qa_renewed_association_id'::uuid, :'qa_attachment_type_id'::uuid);
select public.biblioteca_definir_tipos_acesso_anexo('a0a10000-0000-4000-8000-000000000003', array[:'qa_attachment_type_id'::uuid]);
select public.biblioteca_definir_tipos_acesso_anexo('a0a10000-0000-4000-8000-000000000004', array[:'qa_attachment_other_type_id'::uuid]);
do $$
begin
  if (select count(*) from public.biblioteca_acervo_digital where livro_id = current_setting('qa.catalog_book_id')::uuid) <> 5 then raise exception 'Biblioteca não listou os documentos interno, público e por associação'; end if;
  if exists (select 1 from storage.buckets where id = 'biblioteca-digital' and public is true) then raise exception 'bucket digital não está privado'; end if;
end;
$$;
do $$
declare v_rejected boolean := false;
begin
  begin
    insert into public.biblioteca_acervo_digital (livro_id, titulo, nome_arquivo, storage_path, content_type, tamanho_bytes, sha256_hex)
    values (current_setting('qa.catalog_book_id')::uuid, 'MIME inválido QA', 'invalido.bin', 'qa/invalido.bin', 'application/octet-stream', 64, repeat('d',64));
  exception when check_violation then v_rejected := true;
  end;
  if not v_rejected then raise exception 'MIME fora da whitelist foi persistido'; end if;
end;
$$;
reset role;
set local role anon;
do $$
begin
  if (select count(*) from public.biblioteca_acervo_digital where id = 'a0a10000-0000-4000-8000-000000000001') <> 0 then raise exception 'catálogo público leu metadado interno'; end if;
  if (select count(*) from public.biblioteca_acervo_digital where id = 'a0a10000-0000-4000-8000-000000000002') <> 1 then raise exception 'catálogo público não leu documento publicado'; end if;
  if exists (select 1 from public.biblioteca_acervo_digital where id in ('a0a10000-0000-4000-8000-000000000003', 'a0a10000-0000-4000-8000-000000000004')) then raise exception 'catálogo anônimo leu anexos limitados a associados'; end if;
end;
$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'leitura_user_id', true);
do $$
begin
  if (select count(*) from public.biblioteca_acervo_digital where id = 'a0a10000-0000-4000-8000-000000000003') <> 1 then raise exception 'associado com tipo permitido não leu seu anexo'; end if;
  if exists (select 1 from public.biblioteca_acervo_digital where id = 'a0a10000-0000-4000-8000-000000000004') then raise exception 'associado leu anexo de outro tipo'; end if;
  if exists (select 1 from public.biblioteca_acervo_digital_tipos_associacao) then raise exception 'associado leu a lista de tipos autorizados'; end if;
end;
$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'biblioteca_user_id', true);
select public.biblioteca_definir_tipo_associacao_ativo(:'qa_attachment_other_type_id'::uuid, false);
do $$
declare v_rejected boolean := false;
begin
  begin
    perform public.biblioteca_definir_tipos_acesso_anexo('a0a10000-0000-4000-8000-000000000003', '{}'::uuid[]);
  exception when check_violation then v_rejected := true;
  end;
  if not v_rejected then raise exception 'anexo limitado aceitou zero tipos'; end if;
  v_rejected := false;
  begin
    perform public.biblioteca_definir_tipos_acesso_anexo('a0a10000-0000-4000-8000-000000000005', array[current_setting('test.qa_attachment_other_type_id', true)::uuid]);
  exception when check_violation then v_rejected := true;
  end;
  if not v_rejected then raise exception 'novo anexo aceitou tipo inativo'; end if;
end;
$$;
reset role;
update public.biblioteca_associacoes set fim_em = current_date
where id = :'qa_renewed_association_id'::uuid;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'leitura_user_id', true);
do $$
begin
  if not exists (select 1 from public.biblioteca_acervo_digital where id = 'a0a10000-0000-4000-8000-000000000003') then
    raise exception 'fim da vigência inclusivo não autorizou o associado até a data final';
  end if;
end;
$$;
reset role;
update public.biblioteca_associacoes set inicio_em = current_date - 2, fim_em = current_date - 1
where id = :'qa_renewed_association_id'::uuid;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'leitura_user_id', true);
do $$
begin
  if exists (select 1 from public.biblioteca_acervo_digital where id = 'a0a10000-0000-4000-8000-000000000003') then
    raise exception 'associação vencida manteve acesso ao anexo';
  end if;
end;
$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'financeiro_user_id', true);
do $$
begin
  if (select count(*) from public.biblioteca_acervo_digital where visibilidade = 'interno') <> 0 then raise exception 'perfil Financeiro leu metadados internos'; end if;
  if (select count(*) from public.biblioteca_acervo_digital where id = 'a0a10000-0000-4000-8000-000000000002') <> 1 then raise exception 'perfil Financeiro não leu metadado público'; end if;
  if exists (select 1 from public.biblioteca_acervo_digital where id in ('a0a10000-0000-4000-8000-000000000003', 'a0a10000-0000-4000-8000-000000000004')) then raise exception 'perfil Financeiro leu anexos restritos a associados'; end if;
end;
$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'livraria_user_id', true);
do $$
declare v_denied boolean := false;
begin
  begin
    insert into public.biblioteca_acervo_digital (livro_id, titulo, nome_arquivo, storage_path, content_type, tamanho_bytes, sha256_hex)
     values (current_setting('qa.catalog_book_id')::uuid, 'Anexo negado', 'negado.pdf', 'livraria/negado.pdf', 'application/pdf', 64, repeat('c',64));
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'perfil Livraria inseriu documento digital da Biblioteca'; end if;
end;
$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'biblioteca_user_id', true);
select public.library_set_work_markers(current_setting('test.qa_work_id')::uuid, '{}'::uuid[]);
do $$
begin
  if exists (select 1 from public.catalogo_livro_marcadores where marcador_id = current_setting('test.qa_marker_id')::uuid) then
    raise exception 'marcadores antigos permaneceram após salvar lista vazia';
  end if;
end;
$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'biblioteca_user_id', true);
insert into public.biblioteca_situacoes_exemplares (codigo, nome, impede_emprestimo, ignorar_inventario)
values ('qa_digital', 'Digital QA', true, true);
update public.exemplares set situacao = 'qa_digital' where codigo = 'QA-IMPORT-COPY-001';
update public.biblioteca_configuracoes set exige_associacao_ativa = false where id is true;
do $$
declare
  v_denied boolean := false;
  v_inventory_id uuid;
begin
  begin
    perform public.library_create_loan(
      (select id from public.exemplares where codigo = 'QA-IMPORT-COPY-001'),
      current_setting('test.associacao_pessoa_id')::uuid,
      current_date + 7,
      current_date
    );
  exception when check_violation then v_denied := true;
  end;
  if not v_denied then raise exception 'situação com bloqueio de empréstimo permitiu circulação'; end if;
  v_inventory_id := public.biblioteca_inventario_iniciar('QA situação ignorada', null, null, null, 'qa_digital');
  if (select total_snapshot from public.biblioteca_inventarios where id = v_inventory_id) <> 0 then
    raise exception 'situação configurada para ignorar apareceu no snapshot de inventário';
  end if;
end;
$$;
insert into public.biblioteca_periodicidades_seriados (codigo, nome, unidade, quantidade)
values ('qa_cada_10_dias', 'A cada 10 dias QA', 'dia', 10);
select set_config('test.qa_frequency_subscription_id', public.biblioteca_seriado_criar_assinatura(
  :'qa_catalog_book_id'::uuid, current_date, 'qa_cada_10_dias', null, 1::smallint, current_date + 30, 'QA periodicidade configurável'
)::text, true);
do $$
begin
  if (select count(*) from public.biblioteca_fasciculos_seriados
      where assinatura_id = current_setting('test.qa_frequency_subscription_id')::uuid) <> 4 then
    raise exception 'periodicidade customizada não gerou previsões a cada dez dias';
  end if;
end;
$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'admin_user_id', true);
select public.rbac_set_permission_override(:'biblioteca_user_id'::uuid, :'approval_permission_id'::uuid, true);
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'biblioteca_user_id', true);
insert into public.biblioteca_fornecedores (nome) values ('Fornecedor Pedido QA') returning id::text as qa_acquisition_supplier_id \gset
select id::text as qa_acquisition_work_id from public.obras where titulo = 'Acervo sintético de QA' limit 1 \gset
select public.biblioteca_pedido_aquisicao_criar(:'qa_acquisition_supplier_id'::uuid, 'Pedido de teste com recebimento parcial')::text as qa_acquisition_order_id \gset
select set_config('test.qa_acquisition_order_id', :'qa_acquisition_order_id', true);
select public.biblioteca_pedido_aquisicao_adicionar_item(:'qa_acquisition_order_id'::uuid, :'qa_acquisition_work_id'::uuid, 2, 18.50)::text as qa_acquisition_item_id \gset
select set_config('test.qa_acquisition_item_id', :'qa_acquisition_item_id', true);
insert into public.biblioteca_fornecedores (nome) values ('Fornecedor Alternativo QA') returning id::text as qa_alternative_supplier_id \gset
select public.biblioteca_pedido_aquisicao_registrar_cotacao(
  :'qa_acquisition_order_id'::uuid, :'qa_acquisition_supplier_id'::uuid, current_date + 30, 0,
  'Proposta original', jsonb_build_array(jsonb_build_object('item_id', :'qa_acquisition_item_id'::uuid, 'preco_unitario', 20.00))
)::text as qa_first_quote_id \gset
select public.biblioteca_pedido_aquisicao_registrar_cotacao(
  :'qa_acquisition_order_id'::uuid, :'qa_alternative_supplier_id'::uuid, current_date + 30, 2.50,
  'Proposta alternativa', jsonb_build_array(jsonb_build_object('item_id', :'qa_acquisition_item_id'::uuid, 'preco_unitario', 19.50))
)::text as qa_selected_quote_id \gset
select set_config('test.qa_selected_quote_id', :'qa_selected_quote_id', true);
select set_config('test.qa_first_quote_id', :'qa_first_quote_id', true);
select public.biblioteca_pedido_aquisicao_transicionar(:'qa_acquisition_order_id'::uuid, 'solicitar');
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'leitura_user_id', true);
do $$
declare v_denied boolean := false;
begin
  begin
    perform public.biblioteca_pedido_aquisicao_transicionar(current_setting('test.qa_acquisition_order_id')::uuid, 'aprovar');
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'usuário sem permissão aprovou pedido da Biblioteca'; end if;
end;
$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'biblioteca_user_id', true);
do $$
declare v_denied boolean := false;
begin
  begin
    perform public.biblioteca_pedido_aquisicao_transicionar(current_setting('test.qa_acquisition_order_id')::uuid, 'aprovar');
  exception when check_violation then v_denied := true;
  end;
  if not v_denied then raise exception 'pedido com cotações foi aprovado sem selecionar uma proposta'; end if;
end;
$$;
do $$
declare v_denied boolean := false;
begin
  begin
    perform public.biblioteca_pedido_aquisicao_receber(current_setting('test.qa_acquisition_item_id')::uuid, 1);
  exception when invalid_parameter_value then v_denied := true;
  end;
  if not v_denied then raise exception 'pedido solicitado recebeu exemplares antes da aprovação'; end if;
end;
$$;
reset role;
update public.biblioteca_cotacoes_aquisicao set validade = current_date - 1
where id = current_setting('test.qa_first_quote_id')::uuid;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'biblioteca_user_id', true);
do $$
declare v_denied boolean := false;
begin
  begin
    perform public.biblioteca_definir_minimo_cotacoes_aquisicao(101);
  exception when invalid_parameter_value then v_denied := true;
  end;
  if not v_denied then raise exception 'mínimo de cotações acima do limite foi aceito'; end if;
end;
$$;
select public.biblioteca_definir_minimo_cotacoes_aquisicao(3);
do $$
declare v_denied boolean := false;
begin
  begin
    perform public.biblioteca_pedido_aquisicao_selecionar_cotacao(current_setting('test.qa_first_quote_id')::uuid);
  exception when invalid_parameter_value then v_denied := true;
  end;
  if not v_denied then raise exception 'cotação vencida foi selecionada'; end if;
end;
$$;
reset role;
update public.biblioteca_cotacoes_aquisicao
set validade = current_date + 30
where id = current_setting('test.qa_first_quote_id')::uuid;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'biblioteca_user_id', true);
select public.biblioteca_pedido_aquisicao_selecionar_cotacao(:'qa_selected_quote_id'::uuid);
do $$
begin
  if (select fornecedor_id from public.biblioteca_pedidos_aquisicao where id = current_setting('test.qa_acquisition_order_id')::uuid)
    <> (select fornecedor_id from public.biblioteca_cotacoes_aquisicao where id = current_setting('test.qa_selected_quote_id')::uuid) then
    raise exception 'seleção da cotação não atualizou o fornecedor do pedido';
  end if;
  if (select preco_unitario from public.biblioteca_itens_pedido_aquisicao where id = current_setting('test.qa_acquisition_item_id')::uuid) <> 19.50 then
    raise exception 'seleção da cotação não atualizou o preço do item';
  end if;
  if (select cotacao.frete + sum(linha.preco_unitario * item.quantidade_solicitada)
      from public.biblioteca_cotacoes_aquisicao cotacao
      join public.biblioteca_itens_cotacao_aquisicao linha on linha.cotacao_id = cotacao.id
      join public.biblioteca_itens_pedido_aquisicao item on item.id = linha.item_pedido_id
      where cotacao.id = current_setting('test.qa_selected_quote_id')::uuid group by cotacao.frete) <> 41.50 then
    raise exception 'total da cotação não conciliou preços dos itens e frete';
  end if;
  if (select count(*) from public.biblioteca_pedido_aquisicao_eventos
      where pedido_id = current_setting('test.qa_acquisition_order_id')::uuid and acao = 'cotacao_registrada') <> 2
    or (select count(*) from public.biblioteca_pedido_aquisicao_eventos
      where pedido_id = current_setting('test.qa_acquisition_order_id')::uuid and acao = 'cotacao_selecionada') <> 1 then
    raise exception 'eventos de cotação não foram auditados';
  end if;
end;
$$;
do $$
declare v_denied boolean := false;
begin
  begin
    perform public.biblioteca_pedido_aquisicao_transicionar(current_setting('test.qa_acquisition_order_id')::uuid, 'aprovar');
  exception when check_violation then v_denied := true;
  end;
  if not v_denied then raise exception 'pedido foi aprovado abaixo do mínimo de fornecedores cotados'; end if;
end;
$$;
select public.biblioteca_definir_minimo_cotacoes_aquisicao(2);
select public.biblioteca_pedido_aquisicao_transicionar(:'qa_acquisition_order_id'::uuid, 'aprovar');
select public.biblioteca_pedido_aquisicao_receber(:'qa_acquisition_item_id'::uuid, 1);
do $$
begin
  if (select status from public.biblioteca_pedidos_aquisicao where id = current_setting('test.qa_acquisition_order_id')::uuid) <> 'parcial' then
    raise exception 'recebimento parcial não atualizou estado do pedido';
  end if;
  if (select count(*) from public.exemplares where numero_pedido like 'BA-%' and origem = 'aquisicao') <> 1 then
    raise exception 'recebimento parcial não criou exemplar rastreável';
  end if;
end;
$$;
select public.biblioteca_pedido_aquisicao_receber(:'qa_acquisition_item_id'::uuid, 1);
do $$
begin
  if (select status from public.biblioteca_pedidos_aquisicao where id = current_setting('test.qa_acquisition_order_id')::uuid) <> 'recebido' then
    raise exception 'recebimento completo não encerrou pedido';
  end if;
  if (select count(*) from public.exemplares where numero_pedido like 'BA-%' and origem = 'aquisicao') <> 2 then
    raise exception 'quantidade integral não foi incorporada ao acervo';
  end if;
end;
$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'financeiro_user_id', true);
insert into public.plano_contas (codigo, nome, tipo) values ('QA-BIB-EXP', 'Despesa Biblioteca QA', 'despesa') returning id::text as qa_biblioteca_expense_account_id \gset
insert into public.centros_custo (nome) values ('Biblioteca QA') returning id::text as qa_biblioteca_expense_center_id \gset
select public.finance_configure_biblioteca_aquisicoes(:'qa_biblioteca_expense_account_id'::uuid, :'qa_biblioteca_expense_center_id'::uuid);
do $$
declare v_order record;
begin
  select * into v_order from public.finance_listar_aquisicoes_biblioteca()
    where pedido_id = current_setting('test.qa_acquisition_order_id')::uuid;
  if v_order.valor_aprovado <> 41.50 or v_order.valor_pago <> 0 or v_order.saldo <> 41.50 then
    raise exception 'Financeiro não recebeu o saldo aprovado da aquisição';
  end if;
end;
$$;
select gen_random_uuid()::text as qa_acquisition_payment_key \gset
select set_config('test.qa_acquisition_payment_key', :'qa_acquisition_payment_key', true);
select public.biblioteca_registrar_pagamento_aquisicao(
  :'qa_acquisition_order_id'::uuid, 20.00, current_date, 'pix', :'qa_acquisition_payment_key'::uuid,
  'NF QA 001', 'Primeira parcela'
)::text as qa_acquisition_payment_id \gset
select set_config('test.qa_acquisition_payment_id', :'qa_acquisition_payment_id', true);
do $$
declare v_denied boolean := false;
begin
  if public.biblioteca_registrar_pagamento_aquisicao(
      current_setting('test.qa_acquisition_order_id')::uuid, 20.00, current_date, 'pix', current_setting('test.qa_acquisition_payment_key')::uuid,
      'NF QA 001', 'Primeira parcela'
    ) <> current_setting('test.qa_acquisition_payment_id')::uuid then
    raise exception 'repetir chave de idempotência duplicou pagamento';
  end if;
  begin
    perform public.biblioteca_registrar_pagamento_aquisicao(
      current_setting('test.qa_acquisition_order_id')::uuid, 20.00, current_date, 'pix', current_setting('test.qa_acquisition_payment_key')::uuid,
      'NF QA 001', 'Conteúdo divergente'
    );
  exception when check_violation then v_denied := true;
  end;
  if not v_denied then raise exception 'chave de idempotência foi reutilizada com dados diferentes'; end if;
end;
$$;
select public.biblioteca_registrar_pagamento_aquisicao(
  :'qa_acquisition_order_id'::uuid, 21.50, current_date, 'transferencia', gen_random_uuid(),
  'NF QA 001', 'Quitação'
);
do $$
declare v_order record; v_denied boolean := false;
begin
  select * into v_order from public.finance_listar_aquisicoes_biblioteca()
    where pedido_id = current_setting('test.qa_acquisition_order_id')::uuid;
  if v_order.valor_pago <> 41.50 or v_order.saldo <> 0 or jsonb_array_length(v_order.pagamentos) <> 2 then
    raise exception 'parcelas de aquisição não conciliam no relatório financeiro';
  end if;
  begin
    perform public.biblioteca_registrar_pagamento_aquisicao(
      current_setting('test.qa_acquisition_order_id')::uuid, 0.01, current_date, 'pix', gen_random_uuid(), null, null
    );
  exception when check_violation then v_denied := true;
  end;
  if not v_denied then raise exception 'pagamento acima do saldo aprovado foi aceito'; end if;
end;
$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'biblioteca_user_id', true);
do $$
declare v_denied boolean := false;
begin
  if exists (select 1 from public.biblioteca_aquisicao_pagamentos) then
    raise exception 'Biblioteca consultou dados financeiros de pagamentos de aquisição';
  end if;
  begin
    perform public.biblioteca_registrar_pagamento_aquisicao(
      current_setting('test.qa_acquisition_order_id')::uuid, 1.00, current_date, 'pix', gen_random_uuid(), null, null
    );
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'perfil da Biblioteca registrou pagamento financeiro'; end if;
end;
$$;
reset role;
insert into public.catalogo_assuntos (nome) values ('QA assunto hierarquia A') returning id::text as qa_subject_a \gset
insert into public.catalogo_assuntos (nome) values ('QA assunto hierarquia B') returning id::text as qa_subject_b \gset
insert into public.catalogo_assuntos (nome) values ('QA assunto hierarquia C') returning id::text as qa_subject_c \gset
select id::text as qa_subject_work_id from public.obras where livro_id = :'qa_catalog_book_id'::uuid limit 1 \gset
select set_config('test.qa_subject_a', :'qa_subject_a', true);
select set_config('test.qa_subject_b', :'qa_subject_b', true);
select set_config('test.qa_subject_c', :'qa_subject_c', true);
insert into public.catalogo_assuntos (nome) values ('QA assunto equivalente D') returning id::text as qa_subject_d \gset
select set_config('test.qa_subject_d', :'qa_subject_d', true);
select public.library_set_subject_relation(:'qa_subject_a'::uuid, :'qa_subject_b'::uuid, 'mais_amplo', true);
select public.library_set_subject_relation(:'qa_subject_b'::uuid, :'qa_subject_c'::uuid, 'mais_amplo', true);
do $$
declare v_denied boolean := false;
begin
  begin
    perform public.library_set_subject_relation(current_setting('test.qa_subject_c')::uuid,
      current_setting('test.qa_subject_a')::uuid, 'mais_amplo', true);
  exception when check_violation then v_denied := true;
  end;
  if not v_denied then raise exception 'hierarquia de assuntos permitiu ciclo'; end if;
end;
$$;
select public.library_set_subject_relation(:'qa_subject_a'::uuid, :'qa_subject_c'::uuid, 'relacionado', true);
select public.library_set_subject_relation(:'qa_subject_a'::uuid, :'qa_subject_d'::uuid, 'equivalente', true);
select public.library_set_work_subjects(:'qa_subject_work_id'::uuid,
  array[:'qa_subject_a'::uuid, :'qa_subject_b'::uuid, :'qa_subject_c'::uuid]);
select public.biblioteca_inventario_iniciar(
  'Inventário QA assunto secundário', 'Filtro por assunto não principal',
  null, :'qa_subject_c'::uuid, null
)::text as qa_secondary_subject_inventory_id \gset
select set_config('test.qa_secondary_subject_inventory_id', :'qa_secondary_subject_inventory_id', true);
do $$
begin
  if (select count(*) from public.catalogo_assunto_relacoes where tipo = 'relacionado'
      and ((assunto_id = current_setting('test.qa_subject_a')::uuid and relacionado_id = current_setting('test.qa_subject_c')::uuid)
        or (assunto_id = current_setting('test.qa_subject_c')::uuid and relacionado_id = current_setting('test.qa_subject_a')::uuid))) <> 2 then
    raise exception 'relação de assunto não foi gravada nos dois sentidos';
  end if;
  if (select count(*) from public.catalogo_livro_assuntos where livro_id = current_setting('qa.catalog_book_id')::uuid) <> 3 then
    raise exception 'obra não recebeu todos os assuntos selecionados';
  end if;
  if (select count(*) from public.catalogo_livro_assuntos where livro_id = current_setting('qa.catalog_book_id')::uuid and principal) <> 1 then
    raise exception 'obra deve manter exatamente um assunto principal';
  end if;
  if (select count(*) from public.catalogo_assunto_relacoes where tipo = 'equivalente'
      and ((assunto_id = current_setting('test.qa_subject_a')::uuid and relacionado_id = current_setting('test.qa_subject_d')::uuid)
        or (assunto_id = current_setting('test.qa_subject_d')::uuid and relacionado_id = current_setting('test.qa_subject_a')::uuid))) <> 2 then
    raise exception 'termo equivalente não foi gravado nos dois sentidos';
  end if;
  if (select total_snapshot from public.biblioteca_inventarios where id = current_setting('test.qa_secondary_subject_inventory_id')::uuid) <> (
    select count(*) from public.exemplares exemplar join public.obras obra on obra.id = exemplar.obra_id
    left join public.biblioteca_situacoes_exemplares situacao on situacao.codigo = exemplar.situacao
    where obra.livro_id = current_setting('qa.catalog_book_id')::uuid
      and coalesce(situacao.ignorar_inventario, false) is false
  ) then raise exception 'inventário não encontrou exemplares pelo assunto secundário (snapshot %, exemplares obra %)',
    (select total_snapshot from public.biblioteca_inventarios where id = current_setting('test.qa_secondary_subject_inventory_id')::uuid),
    (select count(*) from public.exemplares exemplar join public.obras obra on obra.id = exemplar.obra_id where obra.livro_id = current_setting('qa.catalog_book_id')::uuid);
  end if;
  if not exists (select 1 from public.library_report_breakdown('assunto', null, current_setting('test.qa_subject_c')::uuid)
    where label = 'QA assunto hierarquia C' and exemplares > 0) then
    raise exception 'relatório não encontrou a obra pelo assunto secundário';
  end if;
end;
$$;
reset role;
set local role anon;
do $$
begin
  if not exists (select 1 from public.biblioteca_buscar_catalogo_avancada(p_categoria => 'QA assunto hierarquia C')) then
    raise exception 'OPAC não encontrou obra por assunto secundário';
  end if;
  if not exists (select 1 from public.biblioteca_buscar_catalogo_avancada(p_busca => 'QA assunto hierarquia B')) then
    raise exception 'busca geral do OPAC não encontrou assunto secundário';
  end if;
  if not exists (select 1 from public.biblioteca_buscar_catalogo_avancada(p_categoria => 'QA assunto equivalente D')) then
    raise exception 'filtro de categoria do OPAC não encontrou termo equivalente';
  end if;
  if not exists (select 1 from public.biblioteca_buscar_catalogo_avancada(p_busca => 'QA assunto equivalente D')) then
    raise exception 'busca geral do OPAC não encontrou termo equivalente';
  end if;
end;
$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'livraria_user_id', true);
do $$
begin
  if exists (select 1 from public.biblioteca_situacoes_exemplares where codigo = 'qa_digital') then
    raise exception 'Livraria consultou as regras internas de situação de exemplar';
  end if;
  if exists (select 1 from public.biblioteca_periodicidades_seriados where codigo = 'qa_cada_10_dias') then
    raise exception 'Livraria consultou as periodicidades internas da Biblioteca';
  end if;
  if exists (select 1 from public.biblioteca_pedidos_aquisicao) then
    raise exception 'Livraria consultou pedidos internos de aquisição da Biblioteca';
  end if;
  if exists (select 1 from public.biblioteca_cotacoes_aquisicao) then
    raise exception 'Livraria consultou cotações internas da Biblioteca';
  end if;
  if exists (select 1 from public.catalogo_assunto_relacoes) then
    raise exception 'Livraria consultou relações internas do vocabulário da Biblioteca';
  end if;
  if (select count(*) from public.catalogo_livro_assuntos where livro_id = current_setting('qa.catalog_book_id')::uuid) <> 3 then
    raise exception 'Livraria não recebeu os assuntos compartilhados da obra';
  end if;
  begin
    perform public.biblioteca_pedido_aquisicao_criar(null, 'tentativa pela Livraria');
    raise exception 'Livraria criou pedido de aquisição da Biblioteca';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.biblioteca_pedido_aquisicao_selecionar_cotacao(current_setting('test.qa_selected_quote_id')::uuid);
    raise exception 'Livraria selecionou cotação de aquisição da Biblioteca';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.library_set_subject_relation(null, null, 'relacionado', true);
    raise exception 'Livraria alterou o vocabulário controlado da Biblioteca';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.library_set_work_subjects(null, '{}'::uuid[]);
    raise exception 'Livraria alterou os assuntos atribuídos a uma obra';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;
insert into public.rbac_roles (role_key, nome, modulo)
values ('qa:rbac-manager', 'QA Gestão RBAC', 'usuarios') returning id as qa_rbac_role_id \gset
insert into public.rbac_role_permissions (role_id, permission_id)
select :'qa_rbac_role_id'::uuid, id from public.rbac_permissions where permission_key = 'pode_administrar_usuarios';
insert into public.rbac_user_roles (user_id, role_id)
values (:'biblioteca_user_id'::uuid, :'qa_rbac_role_id'::uuid);
set local role authenticated;
select set_config('request.jwt.claim.sub', :'biblioteca_user_id', true);
do $$
begin
  if (public.get_my_system_permissions() ->> 'pode_administrar_usuarios')::boolean is not true then
    raise exception 'permission RBAC de gestão de usuários não chegou ao usuário delegado';
  end if;
  if not public.can_manage_rbac() then
    raise exception 'can_manage_rbac não reconheceu o papel delegado';
  end if;
end;
$$;
select public.rbac_set_permission_override(:'leitura_user_id'::uuid,
  (select id from public.rbac_permissions where permission_key = 'pode_escalas'), false);
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'leitura_user_id', true);
do $$
declare v_denied boolean := false;
begin
  if public.can_manage_rbac() then raise exception 'usuário sem permissão administrou RBAC'; end if;
  begin
    perform public.rbac_set_permission_override(current_setting('request.jwt.claim.sub')::uuid,
      (select id from public.rbac_permissions where permission_key = 'pode_escalas'), false);
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'RPC de administração RBAC aceitou usuário sem permissão'; end if;
end;
$$;
reset role;
rollback;
\echo 'RLS, gestão RBAC delegada, financeiro de aquisições, pagamentos de multas, OAI-PMH, múltiplos assuntos e hierarquia, cotações, circulação, inventário, OPAC, catálogo, anexos, importações, seriados, relatórios e carteirinha aprovados; dados de teste revertidos.'
