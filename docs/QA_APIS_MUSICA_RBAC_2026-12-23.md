# QA local — autorização das APIs de autores e versões musicais

**Data:** 23/12/2026  
**Escopo:** APIs e Server Actions de cadastro/edição/exclusão de autores e
versões, músicas, sessões de exibição e upload de passes.

## Regra aplicada

As operações seguem `pode_publicar` e os perfis administrativos `diretoria`,
`secretaria` e `comunicacao`, com o perfil administrador também aceito pela
regra compartilhada. A autorização ocorre antes da leitura do corpo ou de
qualquer gravação. Nas APIs, falta de permissão retorna HTTP 403; JSON inválido,
nome ausente ou nome de tipo diferente de texto retorna HTTP 400. As Server
Actions aplicam a mesma validação de RBAC antes de validar ou gravar dados.

## Evidência local

- `npx vitest run tests/musica-lookup-api-security.test.ts tests/musica-lookup-server-actions-security.test.ts tests/musicas-server-actions-security.test.ts tests/musica-passes-route-security.test.ts` —
  4 arquivos de APIs/Server Actions e 24 testes aprovados. Cobre endpoints,
  cadastro de autoridades, CRUD de músicas, mutações de sessões e upload de
  passes; bloqueia chamadas diretas anônimas e valida gravações autorizadas.
- `npm run type-check` — aprovado.

## Limites

Esta verificação cobre as rotas e ações musicais descritas acima. A auditoria
das demais rotas públicas e administrativas do GEEF permanece em andamento.
Nenhuma alteração ou implantação em Supabase remoto foi feita.
