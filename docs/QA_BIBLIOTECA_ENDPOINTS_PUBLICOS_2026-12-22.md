# QA local — limites dos endpoints públicos da Biblioteca

**Data:** 22/12/2026
**Escopo:** feeds RSS e OAI-PMH, consulta de obras e volume das respostas.

## Evidência

- `npx vitest run tests/biblioteca-public-metadata.test.ts tests/biblioteca-rss-route.test.ts tests/biblioteca-oai-pmh-route.test.ts tests/biblioteca-public-copy-count.test.ts` — 4 arquivos aprovados, 17 testes aprovados.
- O RSS limita a lista a 50 itens; os campos são cortados e assuntos são limitados a 20 por obra.
- O OAI-PMH interrompe a carga acima de 10.000 obras, não consulta o catálogo para `ListSets` e respostas inválidas sem necessidade de dados, e recusa XML acima de 5 MB.
- `npx tsc --noEmit` — aprovado.

## Limites conhecidos

- O endpoint de obras digitais continua emitindo redirecionamento assinado individual por documento; não foi aplicada limitação de frequência distribuída.
- Uma consulta `GetRecord` OAI-PMH ainda prepara o conjunto limitado de até 10.000 obras antes de selecionar o identificador. A seleção direta por ID pode reduzir esse custo.
- A auditoria de saídas e scraping ainda precisa cobrir outros módulos e rotas além da Biblioteca.
