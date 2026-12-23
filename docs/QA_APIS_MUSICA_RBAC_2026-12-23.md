# QA local — autorização das APIs de autores e versões musicais

**Data:** 23/12/2026  
**Escopo:** `POST /api/musicas/autores` e `POST /api/musicas/versoes`.

## Regra aplicada

As duas operações exigem `pode_publicar` e aceitam os perfis administrativos
`diretoria`, `secretaria` e `comunicacao`, seguindo a regra já aplicada às
telas de cadastro. A autorização ocorre antes da leitura do corpo ou de
qualquer gravação. Falta de permissão retorna HTTP 403; JSON inválido, nome
ausente ou nome de tipo diferente de texto retorna HTTP 400.

## Evidência local

- `npx vitest run tests/musica-lookup-api-security.test.ts` — 1 arquivo e 8
  testes aprovados. Cobre ambos os endpoints, bloqueio sem autorização,
  validação de payload e gravação do nome normalizado após autorização.
- `npm run type-check` — aprovado.

## Limites

Esta verificação cobre os dois endpoints de escrita citados. A auditoria das
demais rotas públicas e administrativas do GEEF permanece em andamento. Nenhuma
alteração ou implantação em Supabase remoto foi feita.
