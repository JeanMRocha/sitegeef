# QA local — Subledgers Financeiro, Biblioteca e Livraria

**Data:** 23/12/2026  
**Escopo:** Docker local (`supabase_db_geef-biblioteca-local`), transação revertida (`begin; ... rollback;`), somente fixtures sintéticas.  
**Script:** `npm run db:local:test-financeiro-subledgers` (`tests/sql/financeiro-subledgers-conciliacao.sql`).

## Recuperação prévia de integridade do banco local

Ao inspecionar o container restaurado antes deste teste, verificou-se que o banco em execução estava com **0/150** tabelas com RLS ativo, **0** políticas RLS, **0** triggers, **0** FKs e sem o índice único parcial `movimentos_financeiros_origem_uidx`.

Após validar o backup local (`npm run db:local:backup:verify`) e confirmar a integridade de `.local-geef/snapshot/`, o banco local foi reconstruído com:

- `npm run db:local:prepare` (186 migrations)
- `npm run db:local:reset`
- `npm run db:local:import` (21 tabelas, 349 registros, 10 contas locais)

Estado pós-reconstrução confirmado:
- **114** tabelas públicas com RLS ativo (`36` sem RLS, mesmo padrão anterior à recuperação).
- **204** políticas RLS em `public`.
- **46** triggers em `public`.
- **253** foreign keys em `public`.
- `movimentos_financeiros_origem_uidx` presente.
- `npm run db:local:test-rls` aprovado.
- Novo backup íntegro gerado em `.local-geef/backups/geef-local-20261223T235117Z.dump` (1.506.666 bytes).

## Validações executadas em `db:local:test-financeiro-subledgers`

1. **Livraria → Razão:**
   - `finance_configure_livraria` com conta de receita e centro de custo sintéticos.
   - `store_register_movement` registrando venda pendente sem criar lançamento em `movimentos_financeiros`.
   - `store_receive_pending_sale` gerando exatamente 1 lançamento em `movimentos_financeiros` com `origem_modulo='livraria'`, `origem_tipo='movimento_livraria'`, `origem_id=venda.id`, conta e centro aplicados.
   - Segunda chamada a `store_receive_pending_sale` idempotente (mantém 1 lançamento).
2. **Biblioteca (Multas) → Razão:**
   - `finance_configure_biblioteca_multas` com conta e centro sintéticos.
   - Pagamento parcial (R$ 5,00), repetição da mesma `chave_idempotencia` (idempotente) e quitação restante (R$ 10,00) via `biblioteca_registrar_pagamento_parcial_multa`.
   - Status final `paga` e conciliação exata: 2 parcelas = R$ 15,00 no subledger e R$ 15,00 no razão (`origem_modulo='biblioteca'`, `origem_tipo='pagamento_multa_biblioteca'`).
3. **Biblioteca (Aquisições) → Razão:**
   - `finance_configure_biblioteca_aquisicoes` com conta de despesa e centro sintéticos.
   - Pagamento parcial (R$ 30,00), repetição com mesma `chave_idempotencia` (idempotente) e saldo restante (R$ 50,00) via `biblioteca_registrar_pagamento_aquisicao`.
   - Conciliação exata: 2 parcelas = R$ 80,00 no subledger e R$ 80,00 no razão (`origem_modulo='biblioteca'`, `origem_tipo='pagamento_aquisicao_biblioteca'`).
4. **Permissões e integridade de origens:**
   - `livraria` bloqueada em leitura/escrita de `movimentos_financeiros`.
   - `biblioteca` bloqueada em leitura de `movimentos_livraria` e escrita direta em `movimentos_financeiros`.
   - `financeiro` bloqueado ao tentar forjar `origem_modulo/origem_tipo/origem_id` em inserção manual e ao tentar alterar/excluir lançamentos integrados.
   - `leitura` e `anon` bloqueados em `finance_configure_livraria` e `store_receive_pending_sale`.

## Resultado

`npm run db:local:test-financeiro-subledgers` concluiu com exit code **0**. Nenhum dado sintético persistiu (`ROLLBACK`). Nenhuma operação foi feita no Supabase remoto.
