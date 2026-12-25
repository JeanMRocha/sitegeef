# QA local — limites da exportação do catálogo

**Data:** 23/12/2026
**Escopo:** limite de registros, limite de bytes e tipo de conteúdo nas exportações CSV administrativas.

## Evidência

- `npx vitest run tests/biblioteca-catalog-export-route.test.ts tests/biblioteca-csv.test.ts` — 2 arquivos aprovados, 26 testes aprovados.
- O teste solicita os registros 2.500 a 2.549 e confirma que a rota consulta somente esse intervalo. Valores negativos, não inteiros e acima dos limites retornam HTTP 400 antes de consultar o banco.
- O teste de resposta simula uma célula acima de 25 MB e confirma HTTP 413.
- A rota preserva `text/csv; charset=utf-8`, `private, no-store` e acrescenta `X-Content-Type-Options: nosniff` nas respostas CSV.
- `npx tsc --noEmit` — aprovado.
- `git diff --check` — aprovado.

## Limite conhecido

O limite de 25 MB pode exigir uma quantidade por arquivo menor, conforme o tamanho dos campos bibliográficos.
