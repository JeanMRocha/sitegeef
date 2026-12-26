\set ON_ERROR_STOP on
begin;

-- Regressão do E4 (25/12/2026): escrita em public.publicacoes como
-- authenticated. Antes da migration 20261225190000, RLS só tinha
-- policies de SELECT e o insert do editor era negado, quebrando
-- /admin/comunicacao/nova-publicacao para qualquer autor.
--
-- Pré-requisitos (mesmos de historico-funcoes-aniversariantes-noticias.sql):
-- banco local com migrations aplicadas e contas QA sincronizadas
-- (scripts/sync-qa-accounts.mjs): qa-presidente tem pode_publicar
-- em usuarios_sistema; qa-tarefeiro não tem nenhuma flag.
-- Rodar como nos demais db:local:test-* do package.json, ex.:
--   docker cp tests/sql/publicacoes-escrita-editor.sql supabase_db_geef-biblioteca-local:/tmp/publicacoes-escrita-editor.sql
--   docker exec supabase_db_geef-biblioteca-local psql -U postgres -d postgres -v ON_ERROR_STOP=1 -f /tmp/publicacoes-escrita-editor.sql
-- Tudo dentro de transação com rollback no fim: nada persiste.

select id::text as presidente_user_id from auth.users where email = 'qa-presidente@geef.local' \gset
select id::text as tarefeiro_user_id from auth.users where email = 'qa-tarefeiro@geef.local' \gset

-- Fixtures como papel privilegiado (bypassa RLS), como no teste de
-- histórico/aniversariantes: uma publicada e um rascunho.
insert into public.publicacoes (titulo, tipo, conteudo, status, publicado_em)
values ('Notícia Publicada QA Escrita', 'noticia', 'Conteúdo público QA', 'publicado', now())
returning id::text as publicada_id \gset
insert into public.publicacoes (titulo, tipo, conteudo, status, publicado_em)
values ('Rascunho Privado QA Escrita', 'noticia', 'Não deve aparecer para anon nem para quem não publica', 'rascunho', null)
returning id::text as rascunho_id \gset

select set_config('qa.publicada_id', :'publicada_id', true);
select set_config('qa.rascunho_id', :'rascunho_id', true);

-- 1) Editor COM pode_publicar: insert, update e delete passam;
--    lê rascunho (publicacoes_editor_read) e publicada.
--    app_metadata vazio de propósito: a permissão tem de vir de
--    usuarios_sistema/RBAC, não de claim injetada no JWT.
set local role authenticated;
select set_config('request.jwt.claim.sub', :'presidente_user_id', true);
select set_config('request.jwt.claims', '{"sub":"' || :'presidente_user_id' || '","app_metadata":{}}', true);
do $$
declare
  v_id uuid;
  v_status text;
begin
  if not public.has_system_permission('pode_publicar') then
    raise exception 'Pré-requisito ausente: qa-presidente sem pode_publicar (rode scripts/sync-qa-accounts.mjs no banco local)';
  end if;

  insert into public.publicacoes (titulo, tipo, conteudo, status)
  values ('Rascunho do Editor QA', 'noticia', 'Criado pelo editor QA', 'rascunho')
  returning id into v_id;

  update public.publicacoes
  set titulo = 'Rascunho do Editor QA (editado)', status = 'publicado', publicado_em = now()
  where id = v_id
  returning status into v_status;
  if v_status is distinct from 'publicado' then
    raise exception 'Editor com pode_publicar não conseguiu atualizar a publicação';
  end if;

  if not exists (
    select 1 from public.publicacoes
    where id = current_setting('qa.rascunho_id')::uuid
  ) then
    raise exception 'Editor com pode_publicar não leu o rascunho (publicacoes_editor_read)';
  end if;

  delete from public.publicacoes where id = v_id;
  if exists (select 1 from public.publicacoes where id = v_id) then
    raise exception 'Editor com pode_publicar não conseguiu excluir a publicação';
  end if;
end;
$$;
reset role;

-- 2) Autenticado SEM pode_publicar: insert é negado com
--    insufficient_privilege (42501); update/delete não atingem
--    nenhuma linha (0 linhas ou o mesmo erro, conforme a policy);
--    leitura pública continua (vê publicada, não vê rascunho).
set local role authenticated;
select set_config('request.jwt.claim.sub', :'tarefeiro_user_id', true);
select set_config('request.jwt.claims', '{"sub":"' || :'tarefeiro_user_id' || '","app_metadata":{}}', true);
do $$
declare
  v_denied boolean := false;
  v_rows integer;
begin
  if public.has_system_permission('pode_publicar') then
    raise exception 'Pré-requisito inválido: qa-tarefeiro está com pode_publicar';
  end if;

  begin
    insert into public.publicacoes (titulo, tipo, conteudo, status)
    values ('Publicação Indevida QA', 'noticia', 'Não deve entrar', 'rascunho');
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then
    raise exception 'Autenticado sem pode_publicar conseguiu inserir publicação';
  end if;

  v_rows := -1;
  begin
    update public.publicacoes
    set titulo = 'Título adulterado QA'
    where id = current_setting('qa.rascunho_id')::uuid;
    get diagnostics v_rows = row_count;
  exception when insufficient_privilege then v_rows := 0;
  end;
  if v_rows <> 0 then
    raise exception 'Autenticado sem pode_publicar atualizou % linha(s) de publicação', v_rows;
  end if;

  v_rows := -1;
  begin
    delete from public.publicacoes
    where id = current_setting('qa.rascunho_id')::uuid;
    get diagnostics v_rows = row_count;
  exception when insufficient_privilege then v_rows := 0;
  end;
  if v_rows <> 0 then
    raise exception 'Autenticado sem pode_publicar excluiu % linha(s) de publicação', v_rows;
  end if;

  if not exists (
    select 1 from public.publicacoes
    where id = current_setting('qa.publicada_id')::uuid
  ) then
    raise exception 'Autenticado sem pode_publicar perdeu a leitura da notícia publicada';
  end if;
  if exists (
    select 1 from public.publicacoes
    where id = current_setting('qa.rascunho_id')::uuid
  ) then
    raise exception 'Autenticado sem pode_publicar leu rascunho privado';
  end if;
end;
$$;
reset role;

-- 3) anon: leitura pública continua igual (publicada sim, rascunho
--    não) e escrita é negada (sem grant e sem policy).
set local role anon;
do $$
declare v_denied boolean := false;
begin
  if not exists (
    select 1 from public.publicacoes
    where id = current_setting('qa.publicada_id')::uuid
  ) then
    raise exception 'anon não conseguiu ler notícia publicada';
  end if;
  if exists (
    select 1 from public.publicacoes
    where id = current_setting('qa.rascunho_id')::uuid
  ) then
    raise exception 'anon conseguiu ler rascunho privado';
  end if;

  begin
    insert into public.publicacoes (titulo, tipo, conteudo, status)
    values ('Publicação Anônima QA', 'noticia', 'Não deve entrar', 'publicado');
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then
    raise exception 'anon conseguiu inserir publicação';
  end if;
end;
$$;
reset role;

-- 4) O rascunho fixture sobreviveu intacto às tentativas negadas.
do $$
begin
  if not exists (
    select 1 from public.publicacoes
    where id = current_setting('qa.rascunho_id')::uuid
      and titulo = 'Rascunho Privado QA Escrita'
      and status = 'rascunho'
  ) then
    raise exception 'Rascunho fixture foi alterado ou excluído por quem não tem pode_publicar';
  end if;
end;
$$;

rollback;
\echo 'Escrita de publicações: editor com pode_publicar cria/edita/exclui; sem permissão e anon são negados; leitura pública preservada.'
