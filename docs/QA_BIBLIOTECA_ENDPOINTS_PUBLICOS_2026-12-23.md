# QA local — limites dos endpoints públicos da Biblioteca

**Data:** 23/12/2026
**Escopo:** feeds RSS e OAI-PMH, consulta de obras e volume das respostas.

## Evidência

- `npx vitest run tests/biblioteca-public-copy-count.test.ts tests/biblioteca-public-metadata.test.ts tests/biblioteca-public-sort.test.ts tests/biblioteca-slims-p2p-client.test.ts tests/biblioteca-slims-p2p.test.ts tests/biblioteca-oai-pmh.test.ts tests/biblioteca-oai-pmh-route.test.ts tests/biblioteca-rss-route.test.ts` — 8 arquivos aprovados, 44 testes aprovados.
- O RSS limita a lista a 50 itens; os campos são cortados e assuntos são limitados a 20 por obra.
- O OAI-PMH interrompe a carga acima de 10.000 obras, não consulta o catálogo para `ListSets` e respostas inválidas sem necessidade de dados, e recusa XML acima de 5 MB.
- `GetRecord` consulta diretamente o UUID validado do identificador OAI; host de repositório diferente não aciona consulta de dados.
- `npx tsc --noEmit` — aprovado.

## Limites conhecidos

- O endpoint de obras digitais continua emitindo redirecionamento assinado individual por documento; não foi aplicada limitação de frequência distribuída.
- O `Identify` ainda prepara o conjunto limitado de até 10.000 obras para calcular o primeiro datestamp disponível.
- A auditoria de saídas e scraping ainda precisa cobrir outros módulos e rotas além da Biblioteca.
