# QA local — catalogação e importação MARC

**Data:** 23/12/2026

**Ambiente:** Next.js local em `127.0.0.1:3501` e Supabase local isolado em Docker.

## Fluxo autenticado

O operador sintético `fixture-biblioteca` enviou um MARCXML gerado para esta
execução. A prévia classificou uma obra nova, preservou os campos no caminho de
revisão individual e pediu confirmação antes de importar. A RPC autenticada
criou a obra e seus metadados; uma consulta somente leitura ao banco confirmou
uma obra, o ISBN enviado, as autoridades autorais e dois assuntos controlados,
com um marcado como principal. A fixture foi removida ao fim. A importação
também associa autores adicionais com o papel MARC traduzido.

Uma chamada anônima sem corpo ao endpoint MARC retornou HTTP 403. A gravação
usa a RPC transacional MARC, que reaproveita a inclusão catalográfica CSV,
verifica permissão no banco e ignora registros existentes sem substituir seus
metadados ou assuntos. A suíte também cobre recusa de duplicatas dentro do
arquivo e a confirmação explícita. O smoke RBAC de consulta-only mantém a
prévia e confirma que o perfil sem `pode_biblioteca_operar` recebe HTTP 403 ao
tentar importar.

## Execução reproduzível

```powershell
npm run db:local:start
npm run dev:local:qa -- --port 3501
$env:GEEF_LOCAL_QA_PORT = '3501'
npm run qa:local:library-marc-import
```

Resultado observado: `QA MARC autenticado aprovado: prévia, RBAC, confirmação,
RPC transacional, dois autores, dois assuntos e um principal verificados.`

## Verificações automatizadas

- `npx vitest run tests/biblioteca-catalog-import-route.test.ts tests/biblioteca-marc-import.test.ts tests/biblioteca-sru-catalog.test.ts` — 21 testes aprovados.
- `npm run type-check` — aprovado.
- `npm run db:local:test-marc-subjects` — valida a RPC transacional, duplicatas
  e preservação dos assuntos de obras existentes, além de negar chamada direta
  sem permissão de operação.
- `npm run qa:local:library-consult-only` — aprovado; perfil de consulta viu a
  prévia e recebeu HTTP 403 na importação MARC.
- O smoke integrado completo da Biblioteca foi iniciado na porta 3500 e
  interrompeu durante uma navegação da home, antes de alcançar a etapa MARC,
  quando o servidor Next reiniciou por pressão de memória. Por isso a evidência
  autenticada acima vem do smoke MARC focado na instância local correta.
