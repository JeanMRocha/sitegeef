# QA local — carência da multa da Biblioteca

## Regra

A configuração `multa_carencia_dias` aceita inteiros de 0 a 365 e começa em 0.
Na devolução, o banco subtrai a carência dos dias de atraso antes de calcular a
multa. A carência não muda o vencimento nem a indicação de atraso. O teto da
multa continua sendo aplicado ao valor calculado.

## Verificação automatizada

`tests/sql/biblioteca-regras-circulacao.sql` usa dois dias de carência, R$ 2,00
por dia e devolução três dias após o prazo. O resultado esperado é um dia
cobrado e multa de R$ 2,00. O teste inteiro roda em transação e termina com
rollback. `tests/admin-library-actions-security.test.ts` verifica que 366 dias
são recusados antes de abrir cliente de banco.

## Execução local

Aplicar a migration no banco Docker local e executar:

```powershell
npm run db:local:test-circulation-policy
npm run type-check
npx vitest run tests/admin-library-actions-security.test.ts
```

Nenhuma migration foi aplicada ao Supabase remoto nesta etapa.
