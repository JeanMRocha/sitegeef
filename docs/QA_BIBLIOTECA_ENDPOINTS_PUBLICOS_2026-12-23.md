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

## Limites conhecidos

- A cota de 20 emissões por cliente/minuto é mantida por processo neste checkout; réplicas do Next.js não compartilham o contador. Não há um limitador distribuído implementado para esse endpoint.
- O `Identify` ainda prepara o conjunto limitado de até 10.000 obras para calcular o primeiro datestamp disponível.
- A auditoria de saídas e scraping ainda precisa cobrir outros módulos e rotas além da Biblioteca.
