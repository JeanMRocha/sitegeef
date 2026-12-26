begin;

-- E4 (25/12/2026): criar/editar/excluir publicação em
-- /admin/comunicacao falhava sempre com erro genérico.
--
-- Causa: a migration 20261225140000 ativou RLS em public.publicacoes
-- criando somente policies de SELECT (publicacoes_public_read e
-- publicacoes_editor_read) e grant select. Sem policy/grant de
-- INSERT/UPDATE/DELETE, toda escrita do usuário autenticado
-- (publishable key + cookies, papel authenticated, sujeito a RLS)
-- é negada, inclusive para quem tem pode_publicar.
--
-- Correção aditiva: escrita direta na tabela para authenticated,
-- liberada somente para quem passa em
-- public.has_system_permission('pode_publicar') — o mesmo critério
-- da leitura de editor (publicacoes_editor_read) e do gate da tela
-- (app/admin/comunicacao/layout.tsx). Observação: a função também
-- retorna true para perfil/site_role administrador, como já ocorre
-- na leitura de editor.
--
-- As policies de SELECT são recriadas idênticas às da
-- 20261225140000 para esta migration ser autossuficiente e
-- idempotente, mesmo se aquela ainda não estiver aplicada no
-- Supabase de produção. Sem isso, ativar RLS só com policies de
-- escrita derrubaria a leitura pública de /noticias.
--
-- Sem restrição de status nem de autor_id: o fluxo atual permite ao
-- editor escolher o autor na lista e publicar salvando
-- status = 'publicado' (lib/publicacoes-repository.ts); restringir
-- aqui quebraria esse fluxo. Qualquer endurecimento (ex.: só
-- rascunho no insert) é decisão separada.

alter table public.publicacoes enable row level security;

-- Estado de privilégios determinístico, no padrão das migrations
-- recentes: fecha grants herdados e concede só o necessário.
-- service_role não é afetado.
revoke all on public.publicacoes from public, anon, authenticated;
grant select on public.publicacoes to anon, authenticated;
grant insert, update, delete on public.publicacoes to authenticated;

-- Leitura (idêntica à 20261225140000, linhas 149-156)
drop policy if exists publicacoes_public_read on public.publicacoes;
create policy publicacoes_public_read
  on public.publicacoes for select to anon, authenticated
  using (status = 'publicado');

drop policy if exists publicacoes_editor_read on public.publicacoes;
create policy publicacoes_editor_read
  on public.publicacoes for select to authenticated
  using (public.has_system_permission('pode_publicar'));

-- Escrita do editor (novo)
drop policy if exists publicacoes_editor_insert on public.publicacoes;
create policy publicacoes_editor_insert
  on public.publicacoes for insert to authenticated
  with check (public.has_system_permission('pode_publicar'));

drop policy if exists publicacoes_editor_update on public.publicacoes;
create policy publicacoes_editor_update
  on public.publicacoes for update to authenticated
  using (public.has_system_permission('pode_publicar'))
  with check (public.has_system_permission('pode_publicar'));

drop policy if exists publicacoes_editor_delete on public.publicacoes;
create policy publicacoes_editor_delete
  on public.publicacoes for delete to authenticated
  using (public.has_system_permission('pode_publicar'));

commit;
