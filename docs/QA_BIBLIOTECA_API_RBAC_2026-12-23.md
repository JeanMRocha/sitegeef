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

## Escopo dos papéis personalizados (23/12)

A migration local `20261225060000_rbac_papeis_permissoes_por_modulo.sql` faz
as RPCs de criação e edição recusarem permissões de outro módulo em papéis de
área. O módulo `geef` permanece disponível para papéis intencionalmente
multimódulo. A tela seleciona o módulo e exibe suas permissões; escolher uma
área remove seleções de outras áreas. Papéis antigos com permissões cruzadas
abrem como `geef`, mantendo as seleções visíveis para revisão. A RPC repete a
validação no banco.

- `npm run db:local:test-rbac-roles` — aprovado após aplicar a migration no
  Docker local. Verificou recusa em criação e edição de papéis de área, criação
  de papel multimódulo `geef`, proteção dos papéis de sistema e trilha de
  auditoria; a transação terminou com `ROLLBACK`.
- `npm run type-check` — aprovado.
- `npx eslint app/admin/usuarios/papeis/page.tsx components/admin/rbac/permission-selector.tsx` — aprovado.
- `npx vitest run tests/rbac-permission-selector-state.test.ts` — 4 testes
  aprovados: seleção por módulo, limpeza de seleção cruzada e preservação de
  papéis legados multimódulo.

O banco local não tinha papéis personalizados com permissões de outro módulo.
Nenhuma migration foi enviada ao Supabase remoto.

## Validação visual autenticada

`npm run qa:local:rbac-role-selector` passou autenticado no runtime QA local de
desenvolvimento (porta 3505). O smoke confirmou dez grupos visíveis ao escolher
`geef`, somente o grupo Biblioteca ao escolher `biblioteca`, remoção de uma
permissão de Escalas ao trocar para Biblioteca e seleção válida de uma permissão
da própria Biblioteca. O teste não submeteu os formulários nem gravou dados.
Na primeira execução, o atributo nativo `hidden` foi sobreposto pelo estilo de
`.area-section`; a renderização foi alterada para montar apenas os grupos do
módulo ativo e o smoke passou após a correção.
