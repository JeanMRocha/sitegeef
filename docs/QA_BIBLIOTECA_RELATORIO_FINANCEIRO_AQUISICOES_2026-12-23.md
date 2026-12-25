# QA — relatório financeiro de aquisições da Biblioteca

## Cobertura implementada

- Soma de parcelas em centavos e agrupamento por mês e forma de pagamento.
- Distinção entre pagamentos filtrados pelo período e posição atual dos pedidos.
- Exclusão de pedidos cancelados da posição aprovada/em aberto, preservando
  suas parcelas históricas nos totais pagos do período.
- Período inclusivo, data impossível e intervalo invertido.
- Página mantém HTTP 200 para consulta inválida, exibe alerta e oculta o CSV;
  endpoint de exportação retorna HTTP 400.
- Página e CSV protegidos pelo gate Financeiro.
- API nega Financeiro sem sessão e o perfil Biblioteca, que não possui acesso
  financeiro.
- CSV privado com `Cache-Control: private, no-store` e cabeçalho de prevenção a
  sniffing de conteúdo.
- Relatório operacional da Biblioteca continua sem valores de pagamentos.

## Verificações

- `npx vitest run tests/biblioteca-acquisition-finance-report.test.ts` — 3 testes.
- ESLint nos arquivos TypeScript alterados — passou.
- `npm run type-check` — passou.
- `npm run qa:local:library-module` — passou com 56 grupos autenticados; inclui
  relatório, CSV privado, rejeição de data inválida e negação anônima.
- `npm run qa:local:library-suite` — 45/45 comandos; 823 testes em 82 arquivos,
  type-check, RBAC autenticado, smoke da Biblioteca, consulta-only e relatórios
  em volume.
