# QA local — RBAC nas APIs da Biblioteca

**Data:** 23/12/2026

## Evidência

- `npx vitest run tests/biblioteca-module-api-rbac.test.ts tests/biblioteca-marcxml-export-route.test.ts tests/biblioteca-serial-report-export.test.ts tests/biblioteca-catalog-export-route.test.ts` — 4 arquivos, 19 testes aprovados.
- `npx tsc --noEmit` — aprovado.
- `npx vitest run tests/biblioteca-server-actions-guards.test.ts tests/admin-library-actions-security.test.ts` — 315 testes aprovados. A verificação estrutural cobre os 130 exports assíncronos nos arquivos `actions.ts`, 70 Server Actions inline em páginas e 21 handlers HTTP administrativos. Cada entrada tem guarda direta ou delega explicitamente a uma ação/rota protegida.
- `npm run qa:local:library-consult-only` — aprovado com sessão de consulta no Supabase local: leitura dos fluxos consultáveis, controles de escrita ocultos e upload negado com HTTP 403.
- Upload, publicação e remoção de documentos digitais e importação de bibliografia/exemplares exigem `pode_biblioteca_operar`.
- Exportação MARC e relatório de desempenho de periódicos exigem `pode_biblioteca_consultar`.
- As rotas negam a solicitação antes de ler o formulário ou consultar os dados quando a permissão está ausente.
