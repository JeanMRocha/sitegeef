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

## Importar snapshot sanitizado

O snapshot fica em `.local-geef/snapshot/public/`. O sanitizer anonimiza campos
pessoais, remapeia IDs Auth, remove URLs de áudio remotas e escreve um manifesto
com contagens. Para importar no stack local:

```powershell
npm run db:local:sanitize
npm run db:local:import
```

A importação substitui os dados de todas as tabelas `public` locais pelos dados
sanitizados do snapshot e cria contas sintéticas em `auth.users`. Ela não altera
o projeto remoto. As credenciais locais ficam em `.local-geef/QA_ACCOUNTS.md`.
As cinco contas fixture usam senha compartilhada apenas no arquivo local. O
importador preenche os campos de identidade exigidos pelo GoTrue local; os cinco
logins foram verificados via endpoint local de senha.

## Reconciliação local

O histórico canônico contém bundles com versões repetidas e algumas dependências
que não funcionam em replay vazio. `scripts/prepare-local-geef.mjs` cria uma
sequência local única e aplica três ajustes de ordem para dependências já
observadas: função de admin antes das policies de pessoas, tabela de solicitações
LGPD antes da retenção e tabela de músicas antes de sua relação de versões.

As migrations de instituição foram ajustadas para adicionar a FK após a tabela
de pessoas e inserir a linha singleton após adicionar as colunas correspondentes.
Essas correções são idempotentes e preservam o resultado esperado em banco novo.

O bootstrap local não é um histórico para `db push` e não deve ser aplicado ao
remoto. Para migrations remotas, continue usando `npm run migration:gate` e o
fluxo gated documentado em `docs/SUPABASE_MIGRATION_SOURCE_OF_TRUTH.md`.

## Estado atual

O replay local foi conferido com 39 migrations e 77 tabelas físicas em
`public`. O snapshot local inclui 21 tabelas com registros, sanitizados antes
da importação, e contas sintéticas que preservam os perfis para QA.
O manifesto registra 349 linhas de origem. O importador também cria cinco
contas fixture; os gatilhos de Auth e as tabelas auxiliares de perfis/usuários
podem elevar as contagens finais dessas tabelas locais.
