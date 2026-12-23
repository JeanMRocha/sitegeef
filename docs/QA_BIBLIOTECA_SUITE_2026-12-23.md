# QA local integrado da Biblioteca

**Data:** 23/12/2026
**Comando:** `npm run qa:local:library-suite`

## Resultado

- 32 de 32 etapas concluídas com código zero no Supabase local em Docker. A suíte não importou nem reinicializou o banco e não acessou Supabase remoto.
- Bloco Vitest: 60 arquivos e 416 testes aprovados.
- `npm run type-check`: aprovado.
- Smoke da Biblioteca: 49 grupos aprovados; 51 páginas administrativas redirecionaram sessões anônimas e 16 handlers administrativos retornaram HTTP 403 sem sessão.
- RBAC de consulta: consulta ao catálogo remoto, acervo digital e intercâmbio permitida; gravações e upload negados com HTTP 403.
- Volume dos relatórios: resumo 200/205; lista completa 25 + 25/205; CSV detalhado e geral 205/205; atrasados 2 e CSV 2/2; consulta móvel a 390 px sem overflow.
- A tela de catálogo confirmou o formulário de exportação por lotes, os campos de posição inicial e quantidade e seus limites máximos.

## Estado dos serviços

- QA em `3501`: encerrado após a suíte.
- GEEF público em `3500`: HTTP 200 após o encerramento do QA.
- `next-env.d.ts`: restaurado para `.next-dev/types/routes.d.ts`; `tsconfig.tsbuildinfo` preservado por ser uma alteração preexistente.
