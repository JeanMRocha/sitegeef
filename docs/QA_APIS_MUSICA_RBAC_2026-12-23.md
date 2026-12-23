# QA local — autorização das APIs de autores e versões musicais

**Data:** 23/12/2026  
**Escopo:** APIs e Server Actions de cadastro/edição/exclusão de autores e
versões, músicas e sessões de exibição.

## Regra aplicada

Todas as operações de escrita exigem `pode_publicar` e aceitam os perfis administrativos
`diretoria`, `secretaria` e `comunicacao`, seguindo a regra já aplicada às
telas de cadastro. A autorização ocorre antes da leitura do corpo ou de
qualquer gravação. Nas APIs, falta de permissão retorna HTTP 403; JSON inválido,
nome ausente ou nome de tipo diferente de texto retorna HTTP 400. As Server
Actions aplicam a mesma validação de RBAC antes de validar ou gravar dados.

## Evidência local

- `npx vitest run tests/musica-lookup-api-security.test.ts tests/musica-lookup-server-actions-security.test.ts tests/musicas-server-actions-security.test.ts` —
  3 arquivos e 22 testes aprovados. Cobre endpoints, cadastro de autoridades,
  CRUD de músicas e mutações de sessões, bloqueio de chamadas diretas,
  validação de payload e gravação autorizada.
- `npm run type-check` — aprovado.

## Limites

Esta verificação cobre os dois endpoints de escrita citados. A auditoria das
demais rotas públicas e administrativas do GEEF permanece em andamento. Nenhuma
alteração ou implantação em Supabase remoto foi feita.
