# PR-A — Escrita de publicações pelo editor (correção do E4)

Nota da PR proposta em 25/12/2026, a partir da `main` do
`JeanMRocha/sitegeef` em `f01bc9565a01d2c5f548f3181435c48e62264522`
(merge da PR #7, TypeScript 6.0.3). Nada foi escrito no GitHub nem
aplicado no Supabase; esta nota acompanha a proposta para aprovação
antes de abrir a PR.

> Caminho desta nota: o sitegeef não tem `docs/pr-notes/` (padrão do
> site-valedasfrutas). Aqui as notas de QA/regressão vivem soltas em
> `docs/` no formato `QA_<TEMA>_<DATA>.md` (ex.:
> `docs/QA_RBAC_PATRIMONIO_2026-12-23.md`), por isso o caminho
> proposto é `docs/QA_PUBLICACOES_ESCRITA_EDITOR_2026-12-25.md`.
> Se a decisão for unificar com o padrão `docs/pr-notes/`, é só
> mover o arquivo ao abrir a PR.

## Causa

Em `/admin/comunicacao/nova-publicacao`, "Criar rascunho" falhava
sempre com "Não foi possível criar a publicação." (3 tentativas,
qualquer autor; lista seguia 0/0/0 — log de erros E4).

Cadeia conferida na `main` atual:

- `lib/publicacoes-repository.ts:16-18` insere direto em
  `publicacoes` (`insert(...).select().single()`); update e delete
  também são diretos na tabela (linhas 20-27). O cliente é o papel
  `authenticated` (publishable key + cookies), sujeito a RLS — não é
  service role nem RPC.
- A tabela (`supabase/migrations/20260515_geef_erp.sql:645-654`) só
  exige `titulo`; não é campo faltando nem enum divergente.
- A migration
  `supabase/migrations/20261225140000_historico_funcoes_aniversariantes_noticias.sql:147-158`
  ativou RLS em `public.publicacoes` criando **somente** policies de
  SELECT (`publicacoes_public_read` para anon/authenticated com
  `status = 'publicado'`; `publicacoes_editor_read` para
  authenticated com `has_system_permission('pode_publicar')`) e
  `grant select`. Busca na `main` confirma: nenhuma migration tem
  policy ou grant de INSERT/UPDATE/DELETE em `publicacoes` (só a de
  criação da tabela, a `...140000` e uma menção em comentário na
  `20260802010000_reuniao_publica_avisos.sql`).
- Resultado: toda escrita de usuário autenticado é negada, inclusive
  de quem tem `pode_publicar`. Editar/publicar/excluir quebram pelo
  mesmo motivo, não só criar. O detalhe do erro é descartado em
  `app/admin/comunicacao/actions.ts` (`if (error) return null`) —
  isso é a PR-B, fora desta PR.
- Por que não foi pego: `tests/sql/historico-funcoes-aniversariantes-noticias.sql`
  insere publicações como papel privilegiado (bypassa RLS) e testa
  só a leitura; nenhum teste exercitava escrita como `authenticated`.

## Mudança, arquivo a arquivo

1. **`supabase/migrations/20261225190000_publicacoes_escrita_editor.sql`** (novo)
   - Numeração: próxima livre na sequência da `main` atual (última é
     `20261225180000_jornada_tarefeiro_sindicancia_regras_estatuto.sql`).
     Se outra migration entrar antes, renumerar para a próxima livre.
   - `begin;`/`commit;`, `drop policy if exists` antes de cada
     `create policy` — idempotente, no estilo das migrations recentes.
   - `revoke all ... from public, anon, authenticated` + grants
     mínimos (`select` para anon/authenticated;
     `insert, update, delete` só para authenticated), padrão das
     migrations recentes (ex.: `20261225170000`, linhas 23-24).
     `service_role` não é afetado.
   - Recria as duas policies de SELECT **idênticas** às da
     `...140000` (linhas 149-156), para a migration ser
     autossuficiente mesmo se aquela ainda não estiver aplicada em
     produção. Sem isso, ativar RLS só com policies de escrita
     derrubaria a leitura pública de `/noticias`.
   - Novas policies separadas por operação, nome seguindo as
     existentes: `publicacoes_editor_insert` (`with check`),
     `publicacoes_editor_update` (`using` + `with check`) e
     `publicacoes_editor_delete` (`using`), todas
     `to authenticated` com
     `public.has_system_permission('pode_publicar')` — mesmo critério
     da `publicacoes_editor_read` e do gate da tela
     (`app/admin/comunicacao/layout.tsx:13-15`).
   - Sem restrição de `status` nem de `autor_id`: o fluxo atual
     escolhe o autor na lista e publica salvando
     `status = 'publicado'`; restringir quebraria esse fluxo.
   - Observação herdada da função: `has_system_permission` também
     retorna true para perfil/`site_role` administrador
     (`20261223350000_rbac_biblioteca_consulta_operacao.sql`, trecho
     final da função), como já ocorre na leitura de editor.
2. **`tests/sql/publicacoes-escrita-editor.sql`** (novo)
   - Mesmo padrão dos testes SQL existentes (`\set ON_ERROR_STOP on`,
     `begin;` … `rollback;`, `\echo` final, contas QA
     `qa-presidente`/`qa-tarefeiro`, `set local role` +
     `request.jwt.claim.sub`, como em
     `tests/sql/historico-funcoes-aniversariantes-noticias.sql`).
   - Editor com `pode_publicar` (qa-presidente, flag em
     `usuarios_sistema` via `scripts/sync-qa-accounts.mjs:55`):
     insert/update/delete passam; lê rascunho.
   - Autenticado sem `pode_publicar` (qa-tarefeiro): insert negado
     com `insufficient_privilege`; update/delete não atingem linhas;
     leitura pública continua (vê publicada, não vê rascunho).
   - `anon`: leitura pública igual; insert negado.
   - `app_metadata` vazio nas claims, para a permissão vir de
     `usuarios_sistema`/RBAC e não de claim injetada. Pré-condições
     falham com mensagem clara se as contas QA não estiverem
     sincronizadas no banco local.
3. **`docs/QA_PUBLICACOES_ESCRITA_EDITOR_2026-12-25.md`** (novo) —
   esta nota.
4. **`package.json`** (trecho a aplicar na PR, seguindo o padrão da
   linha do `db:local:test-historico-aniversariantes`):
   ```json
   "db:local:test-publicacoes-escrita": "docker cp tests/sql/publicacoes-escrita-editor.sql supabase_db_geef-biblioteca-local:/tmp/publicacoes-escrita-editor.sql && docker exec supabase_db_geef-biblioteca-local psql -U postgres -d postgres -v ON_ERROR_STOP=1 -f /tmp/publicacoes-escrita-editor.sql"
   ```
   Os testes SQL não rodam no CI (`.github/workflows/test.yml` roda
   vitest/lint/type-check); são validação manual no banco local.
5. **`supabase/MIGRATION_MANIFEST.json`** (entrada a aplicar na PR):
   ```json
   { "file": "20261225190000_publicacoes_escrita_editor.sql", "state": "pending" }
   ```
   **Atenção — divergência pré-existente:** na `main` atual o
   manifesto tem 186 arquivos e o diretório tem 194 migrations;
   faltam no manifesto justamente `20261225110000` a
   `20261225180000` (inclusive a `...140000` do E4). Além disso há
   10 migrations `pending` antigas (`20261224230000` a
   `20261224320000`) e o `scripts/apply-migration.js` só aplica a
   primeira da fila de pendentes, depois do
   `npm run migration:gate`. Ou seja: do jeito que está, o gate
   reprova e a aplicação pelo comando gated fica bloqueada até
   reconciliar manifesto/fila — decisão de quem aplica, fora do
   escopo desta PR. A fonte de verdade
   (`docs/SUPABASE_MIGRATION_SOURCE_OF_TRUTH.md`) proíbe contornar o
   gate com `db push`, `migration repair` ou SQL Editor.

Nenhum arquivo de aplicação (`app/`, `lib/`, `components/`) muda
nesta PR.

## Risco

- Baixo e contido: só amplia escrita de `publicacoes` para quem já
  passa no gate da tela e já lê tudo pela `publicacoes_editor_read`.
  Leitura pública não muda (mesma policy, mesmo grant).
- Quem ganha escrita: `pode_publicar` efetivo (flag em
  `usuarios_sistema`, papel RBAC, override ou `app_metadata`) e
  administrador, pelo critério herdado da função. Se a intenção for
  administrador **não** escrever sem `pode_publicar`, isso exige
  mudar o critério também na leitura de editor — decisão separada,
  não embutida aqui.
- Editor pode inserir já como `publicado` e escolher qualquer
  `autor_id` da lista: é o comportamento que a tela já prevê; a
  policy não endurece além disso.
- O `revoke all` fecha qualquer grant herdado de `anon`/
  `authenticated`/`public` na tabela. Se algum outro fluxo
  (desconhecido no código da `main`) escrevia em `publicacoes` com
  outro papel além de `service_role`, ele passa a depender de
  `pode_publicar`. No código conferido, só
  `lib/publicacoes-repository.ts` escreve na tabela.

## Como validar

Sem acesso ao Supabase do GEEF daqui; os itens 1-3 são confirmações
de quem tem acesso, antes/depois de aplicar:

1. **Estado atual em produção** (fecha a causa 100%):
   ```sql
   select relrowsecurity from pg_class where oid = 'public.publicacoes'::regclass;
   select policyname, cmd, roles from pg_policies
    where schemaname = 'public' and tablename = 'publicacoes';
   select grantee, privilege_type from information_schema.role_table_grants
    where table_schema = 'public' and table_name = 'publicacoes';
   select version, name from supabase_migrations.schema_migrations
    where name like '%historico_funcoes%' or name like '%publicacoes%';
   ```
   Esperado hoje: RLS ligado, só as duas policies de SELECT, sem
   grant de escrita para `authenticated` (ou com grant herdado, mas
   sem policy de escrita — os dois casos são corrigidos por esta
   migration).
2. **Código do erro**: log do servidor no clique de "Criar
   rascunho" (`console.error` em
   `app/admin/comunicacao/nova-publicacao/page.tsx`) ou resposta do
   PostgREST. Esperado: `42501`, com mensagem de violação de RLS
   ("new row violates row-level security policy") ou de permissão
   negada na tabela — a distinção diz se faltava policy, grant ou
   os dois, mas não muda a correção.
3. **Quem vai publicar tem `pode_publicar` efetivo**: o gate da tela
   passou no teste de 25/12, o que sugere que sim; confirmar na
   tela de usuários/RBAC para a conta que for publicar a notícia
   dos 99 anos.
4. **Banco local**: aplicar as migrations localmente e rodar
   `npm run db:local:test-publicacoes-escrita` (script do item 4) e
   o teste vizinho `npm run db:local:test-historico-aniversariantes`
   para garantir que a leitura pública não regrediu.
5. **Depois de aplicar em produção**: criar rascunho em
   `/admin/comunicacao/nova-publicacao`, editar, publicar e excluir
   uma publicação de teste; conferir `/noticias` deslogado (só
   publicadas) e a lista do admin (rascunhos visíveis ao editor).

## Como voltar atrás

Rollback é só de permissão; nenhum dado é apagado e a leitura
pública fica como está. Voltar atrás recria o sintoma do E4
(escrita do editor negada), então só faz sentido se a escrita nova
causar problema maior:

```sql
begin;
drop policy if exists publicacoes_editor_insert on public.publicacoes;
drop policy if exists publicacoes_editor_update on public.publicacoes;
drop policy if exists publicacoes_editor_delete on public.publicacoes;
revoke insert, update, delete on public.publicacoes from authenticated;
commit;
```

As policies de SELECT recriadas por esta migration **não** devem ser
removidas no rollback: são as mesmas da `...140000` e sustentam a
leitura pública e a de editor. Publicações criadas enquanto a
migration esteve aplicada permanecem na tabela.
