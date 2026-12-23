# QA local — limites da exportação do catálogo

**Data:** 22/12/2026  
**Escopo:** limite de registros, limite de bytes e tipo de conteúdo nas exportações CSV administrativas.

## Evidência

- `npx vitest run tests/biblioteca-catalog-export-route.test.ts tests/biblioteca-csv.test.ts` — 2 arquivos aprovados, 26 testes aprovados.
- O teste de volume simula 100.000 obras e uma linha excedente; a rota termina com HTTP 413 após a consulta do lote excedente, sem carregar o catálogo ilimitado.
- O teste de resposta simula uma célula acima de 25 MB e confirma HTTP 413.
- A rota preserva `text/csv; charset=utf-8`, `private, no-store` e acrescenta `X-Content-Type-Options: nosniff` nas respostas CSV.
- `npx tsc --noEmit` — aprovado.
- `git diff --check` — aprovado.

## Limite conhecido

A interface administrativa ainda solicita a exportação integral e não oferece filtros ou lotes. Se um catálogo ultrapassar 100.000 registros ou 25 MB, a exportação é recusada; a divisão operacional ainda precisa ser implementada.
