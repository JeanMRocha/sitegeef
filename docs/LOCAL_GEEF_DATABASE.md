# Banco local GEEF

O banco local usa um workdir isolado em `.local-geef/`. O bootstrap copia as
migrations canônicas e atribui versões locais únicas; os arquivos versionados e
as versões remotas permanecem intactos.

## Preparar e iniciar

```powershell
npm run db:local:prepare
npm run db:local:start
```

`db:local:start` inicia Postgres, Auth, REST e os demais serviços do Supabase
local, necessários para testar login e aplicações. Para reconstruir o banco do
zero e reaplicar as migrations, execute `npm run db:local:reset` com o stack
iniciado; depois importe novamente o snapshot sanitizado.

O endpoint Postgres local é `127.0.0.1:54322`, banco `postgres`, usuário e senha
`postgres`. Esse stack tem `project_id = geef-biblioteca-local` e não usa o
projeto remoto.

`db reset` apaga e recria **somente o banco local** para aplicar as migrations
geradas. Não use `db reset` sem `--workdir .local-geef`.

## Backup e ensaio de restauração do banco local

O dump completo do PostgreSQL Docker e seu manifesto ficam em
`.local-geef/backups/`, diretório ignorado pelo Git. O backup usa formato custom
do `pg_dump`, grava tamanho e SHA-256 e valida a leitura com `pg_restore --list`:

```powershell
npm run db:local:backup
npm run db:local:backup:verify
npm run db:local:backup:restore-check
```

`restore-check` restaura o arquivo mais recente em um banco descartável com nome
`geef_restore_check_*`, confere se há tabelas públicas e remove somente esse
banco ao terminar. Para conferir um arquivo específico, passe seu caminho ao
script: `node scripts/db-local-backup.mjs restore-check
.local-geef/backups/geef-local-AAAAMMDDTHHMMSSZ.dump`. O container de destino é
fixo em `supabase_db_geef-biblioteca-local`; não há opção de URL, nome de
container ou projeto remoto. Esses comandos são para backup e recuperação do
ambiente local; não definem retenção nem recuperação de produção.

## Importar snapshot sanitizado

O snapshot fica em `.local-geef/snapshot/public/`. O sanitizer anonimiza campos
pessoais, remapeia IDs Auth, remove URLs de áudio remotas e escreve um manifesto
com contagens. Para importar no stack local:

```powershell
npm run db:local:sanitize
npm run db:local:import
```

O snapshot atualmente registrado aponta para o projeto
`nycgpokqlmrfzegjlrwa`, foi gerado em 21/12/2026 e contém 21 tabelas públicas
sanitizadas, com 349 linhas de origem. Esse conjunto não inclui tabelas de
catálogo ou circulação (`catalogo_livros`, `obras`, `exemplares`, `emprestimos`
ou tabelas `biblioteca_*`). Assim, o banco local combina as tabelas de aplicação
presentes no snapshot com o schema atual e fixtures sintéticas da Biblioteca;
ele não é uma cópia dos registros bibliográficos ou de circulação do projeto
remoto. O importador cria explicitamente obras, exemplares, empréstimos e
associações sintéticos para os fluxos de QA. Não trate contagens atuais dessas
tabelas como contagens exportadas do remoto.

A importação substitui os dados de todas as tabelas `public` locais pelos dados
sanitizados do snapshot e cria contas sintéticas em `auth.users`. Ela não altera
o projeto remoto. As credenciais locais ficam em `.local-geef/QA_ACCOUNTS.md`.
Os seis perfis fixture usam senha compartilhada apenas no arquivo local. O
importador também preserva identidades sanitizadas do snapshot. Ele preenche os
campos exigidos pelo GoTrue local; as seis hierarquias (administrador,
biblioteca, livraria, financeiro, atendimento e leitura) ficam disponíveis.
Os endereços sintéticos também são incluídos na allowlist local de login. Um
empréstimo com código `QA-BIB-001` exercita os relatórios e a área do leitor
sem depender de dados pessoais do snapshot.

Para iniciar o site com o Supabase local, execute `npm run dev:local:qa` e abra
`http://127.0.0.1:3501`. O comando carrega as chaves do stack local em memória,
valida que a URL é localhost e não reutiliza o `.env` remoto. A porta pode ser
alterada com `npm run dev:local:qa -- --port 3502`.

## Segurança, catálogo, leitores e finanças

As migrations `20261221000000_biblioteca_livraria_rls.sql` e
`20261221010000_biblioteca_operacoes_atomicas.sql` habilitam RLS nas tabelas
de catálogo, exemplares, empréstimos, reservas, produtos, movimentos e razão
financeiro. O catálogo público só mostra obras ativas; o leitor autenticado pode
reservar e cancelar suas próprias reservas. Operações transacionais protegem
exemplares e filas. Vendas pagas da Livraria criam lançamento idempotente no
razão; a conta contábil segue sem atribuição enquanto a instituição não definir
o mapeamento. O Financeiro e a gestão de usuários exigem seus escopos de acesso.

Para executar os testes de isolamento no banco local:

```powershell
npm run db:local:test-rls
```

O catálogo público e a restrição de disponibilidade também podem ser validados
com `npm run db:local:test-opac-pagination` e
`npm run db:local:test-opac-availability`. Os testes usam uma transação e
terminam com `ROLLBACK`; o último confirma que o perfil anônimo chama a RPC,
mas não tem permissão de leitura direta de `public.exemplares`.

O teste assume que o snapshot sanitizado e as contas fixture foram importados.
Ele cria registros marcadores dentro de uma transação e termina com `ROLLBACK`.
As migrations foram validadas no stack local e ainda não foram aplicadas ao
projeto remoto.

## Reconciliação local

O histórico canônico contém bundles com versões repetidas e algumas dependências
que não funcionam em replay vazio. `scripts/prepare-local-geef.mjs` cria uma
sequência local única e aplica três ajustes de ordem para dependências já
observadas: função de admin antes das policies de pessoas, tabela de solicitações
LGPD antes da retenção e tabela de músicas antes de sua relação de versões.

As migrations de instituição foram ajustadas para adicionar a FK após a tabela
de pessoas e inserir a linha singleton após adicionar as colunas correspondentes.
Essas correções são idempotentes e preservam o resultado esperado em banco novo.

### Mapa estável do bootstrap

`supabase/LOCAL_MIGRATION_MAP.json` fixa a versão local gerada para cada arquivo
de origem. `scripts/prepare-local-geef.mjs` preserva esses IDs entre execuções;
quando entra uma migration nova, atribui a próxima versão no fim e atualiza o
mapa versionado. Assim, uma migration retrodatada não desloca as versões locais
já usadas pelo banco Docker. Remover ou renomear uma migration mapeada faz o
bootstrap falhar até que a mudança seja reconciliada explicitamente.

O mapa só nomeia migrations da sequência Docker local. Ele não substitui
`supabase/MIGRATION_MANIFEST.json`, não é um checkpoint remoto e nunca deve ser
usado por `db push`. Revise e commit o mapa junto com cada migration nova.

O banco QA existente pode ter sido criado por versões anteriores do bootstrap,
com IDs locais diferentes. Não o resete para contornar esse estado; faça backup
e valide o replay limpo em um projeto Docker temporário isolado antes de
reconciliar o banco compartilhado de QA.

O bootstrap local não é um histórico para `db push` e não deve ser aplicado ao
remoto. Para migrations remotas, continue usando `npm run migration:gate` e o
fluxo gated documentado em `docs/SUPABASE_MIGRATION_SOURCE_OF_TRUTH.md`.

## Estado atual

O replay local foi conferido com todas as migrations canônicas e as tabelas
físicas geradas pelo schema. O snapshot local inclui 21 tabelas com registros,
sanitizados antes da importação, e contas sintéticas que preservam os perfis
para QA. O fixture de leitura está vinculado a uma pessoa ativa para testar
reservas de leitor sem usar credenciais reais.
O manifesto registra 349 linhas de origem. O importador gera seis perfis fixture
e mantém identidades sanitizadas do snapshot; gatilhos de Auth e tabelas
auxiliares podem elevar as contagens finais dessas tabelas locais.
