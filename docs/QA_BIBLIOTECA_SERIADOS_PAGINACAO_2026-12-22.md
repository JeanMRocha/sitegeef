# QA local — histórico paginado de fascículos

## Alteração

A consulta do Controle de Periódicos deixou de buscar apenas os 500 fascículos
mais recentes. A tela agora consulta páginas de 50 registros e solicita a
contagem exata ao PostgreSQL. A ordenação usa data prevista decrescente e ID
como desempate estável. Uma página inválida volta à primeira; uma página além
do histórico é limitada à última página existente. Filtros de pontualidade são
preservados nos links de navegação.

## Verificação

`tests/biblioteca-serial-issue-pagination.test.ts` cobre páginas inválidas,
contagem vazia/limite e correção de páginas fora do fim.
`tests/biblioteca-serial-actions-pagination.test.ts` verifica que a action usa
faixas de 50 itens e busca a última página real quando a URL excede o total. O
teste SQL do módulo continua cobrindo criação idempotente de previsões,
recebimento atômico, encerramento, cancelamento, permissões e isolamento da
Livraria.

```powershell
npx vitest run tests/biblioteca-serial-issue-pagination.test.ts tests/biblioteca-serial-actions-pagination.test.ts tests/admin-library-actions-security.test.ts
npm run type-check
npm run db:local:test-rls
```

Todos os comandos usam o checkout e o Docker local. Nenhuma migration ou
operação foi feita no Supabase remoto.
