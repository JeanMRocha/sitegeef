# QA local — limites dos endpoints públicos da Biblioteca

**Data:** 23/12/2026
**Escopo:** feeds RSS e OAI-PMH, consulta de obras e volume das respostas.

## Evidência

- `npx vitest run tests/biblioteca-public-copy-count.test.ts tests/biblioteca-public-metadata.test.ts tests/biblioteca-public-sort.test.ts tests/biblioteca-slims-p2p-client.test.ts tests/biblioteca-slims-p2p.test.ts tests/biblioteca-oai-pmh.test.ts tests/biblioteca-oai-pmh-route.test.ts tests/biblioteca-rss-route.test.ts` — 8 arquivos aprovados, 44 testes aprovados.
- O RSS limita a lista a 50 itens; os campos são cortados e assuntos são limitados a 20 por obra.
- O OAI-PMH interrompe a carga acima de 10.000 obras, não consulta o catálogo para `ListSets` e respostas inválidas sem necessidade de dados, e recusa XML acima de 5 MB.
- `GetRecord` consulta diretamente o UUID validado do identificador OAI; host de repositório diferente não aciona consulta de dados.
- `tests/biblioteca-digital-access-route.test.ts` confirma autorização por tipo/vigência e bloqueio da 21ª emissão de URL assinada no mesmo minuto, com HTTP 429, `Retry-After` e `no-store`.
- `npx tsc --noEmit` — aprovado.
- `npm run db:local:test-signed-url-rate-limit` — teste SQL e 32 chamadas
  PostgreSQL simultâneas aprovados: 20 permitidas e 12 bloqueadas.
- `npx vitest run tests/biblioteca-digital-access-route.test.ts` — 5 testes
  aprovados, incluindo limite, hash da chave anônima e falha fechada.
- `npm run type-check` — aprovado.
- O limite de 20 emissões usa RPC transacional PostgreSQL e armazena somente o
  SHA-256 da chave anônima do cliente.
- Falha de conexão ou resposta inválida do limitador impede a consulta do
  documento e a emissão da URL assinada, com HTTP 503 e `no-store`.
- RSS e OAI-PMH formam links com `NEXT_PUBLIC_SITE_URL` HTTPS em produção; host
  de requisição forjado não altera `baseURL`, identificadores nem links RSS.
  Sem configuração, produção responde 503; desenvolvimento usa
  `http://localhost:3500`. Os testes de origem institucional estão em
  `tests/biblioteca-oai-pmh-route.test.ts`,
  `tests/biblioteca-oai-pmh.test.ts` e `tests/biblioteca-rss-route.test.ts`.

## Limites conhecidos

- A auditoria de saídas e scraping ainda precisa cobrir outros módulos e rotas além da Biblioteca.
- A migration e a RPC do limitador foram adicionadas ao checkout; ativação no
  Supabase de produção permanece pendente e não foi executada.

## Identify OAI-PMH sem carregar o catálogo inteiro

`Identify` agora consulta somente a obra pública mais antiga, com UUID e
`atualizado_em`, e cacheia o resultado por até 60 segundos. O teste de rota
confirma que não chama a carga completa do catálogo; testes do repository
confirmam filtros de visibilidade, uma linha de saída, ordenação pelo datestamp
e falha fechada quando o banco responde erro. Os testes OAI direcionados
passaram com **26 casos**, incluindo a recusa de argumentos inválidos antes da
consulta de metadados. O endpoint local retornou HTTP 200, `earliestDatestamp`
e identificador de exemplo contra o Supabase Docker. A suíte geral e o
type-check passaram com **842 testes em 83 arquivos**.
