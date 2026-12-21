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
As seis contas fixture usam senha compartilhada apenas no arquivo local. O
importador preenche os campos de identidade exigidos pelo GoTrue local; as seis
hierarquias (administrador, biblioteca, livraria, financeiro, atendimento e
leitura) ficam disponíveis para QA.

## Segurança de Biblioteca e Livraria

As migrations `20261221000000_biblioteca_livraria_rls.sql` e
`20261221010000_biblioteca_operacoes_atomicas.sql` habilitam RLS nas tabelas
de catálogo, exemplares, empréstimos, reservas, produtos e movimentos. O catálogo
público permite apenas leitura de obras ativas e exemplares disponíveis. Acesso
de equipe depende do papel ou flag correspondente em `usuarios_sistema`. RPCs
transacionais criam e devolvem empréstimos e confirmam/cancelam reservas com
locks nas linhas que controlam cópias e filas. Movimentos da Livraria atualizam
o registro contábil e o saldo do produto na mesma transação; o preço é calculado
no servidor e movimentos de saída não podem deixar o estoque negativo.

Para executar os testes de isolamento no banco local:

```powershell
npm run db:local:test-rls
```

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

O bootstrap local não é um histórico para `db push` e não deve ser aplicado ao
remoto. Para migrations remotas, continue usando `npm run migration:gate` e o
fluxo gated documentado em `docs/SUPABASE_MIGRATION_SOURCE_OF_TRUTH.md`.

## Estado atual

O replay local foi conferido com 39 migrations e 77 tabelas físicas em
`public`. O snapshot local inclui 21 tabelas com registros, sanitizados antes
da importação, e contas sintéticas que preservam os perfis para QA.
O manifesto registra 349 linhas de origem. O importador também cria seis
contas fixture; os gatilhos de Auth e as tabelas auxiliares de perfis/usuários
podem elevar as contagens finais dessas tabelas locais.
