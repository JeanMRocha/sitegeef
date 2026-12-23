# Evidência da suíte local completa — Biblioteca GEEF

**Data:** 22/12/2026  
**Ambiente:** Supabase Docker `geef-biblioteca-local`, fixtures QA sintéticas e
servidor `npm run dev:local:qa -- --port 3501`. Nenhuma migração ou dado foi
escrito no Supabase remoto.

## Resultado

- `npm run qa:local:library-suite` — aprovado, 27 de 27 comandos.
- `npm test` — 59 arquivos e 394 testes aprovados.
- `npm run type-check` — aprovado.
- Testes SQL/RLS de associação, RBAC, empréstimos, reservas, multas, inventário,
  visitas, intercâmbio, aquisição e orçamento — aprovados.
- Concorrência PostgreSQL de circulação, reservas e orçamento — aprovada; os
  limites e a fila permaneceram íntegros com sessões paralelas.
- `npm run qa:local:library-module` — 47 grupos aprovados, incluindo fluxos
  autenticados e 48 páginas/16 APIs negadas a sessões anônimas.
- `npm run qa:local:library-consult-only` — escrita oculta e upload anônimo
  negado com HTTP 403.
- `npm run qa:local:library-report-volume` — resumo 200/205, lista paginada
  25 + 25/205, CSV detalhado e geral 205/205; layout móvel sem overflow.
- Retirada de reserva confirmada — SQL e navegador validaram titularidade,
  criação do empréstimo, reserva `retirado` e exemplar `emprestado` na mesma
  transação.

## Falha encontrada e correção

A primeira execução parou no teste de permissões de aquisições. O fixture do
teste não incluía `approvalTiers`, campo adicionado ao retorno da tela, e a
asserção do botão não considerava o valor total que agora aparece no rótulo.
O fixture e a asserção foram atualizados; o teste direcionado passou e a
execução completa seguinte passou nos 27 comandos.

## Limite da evidência

Esta execução prova o comportamento no banco e no navegador locais, com contas
sintéticas. Não prova aplicação de migrations, RLS ou aceite no Supabase
remoto, nem valida políticas institucionais que dependem de valores a fornecer.
