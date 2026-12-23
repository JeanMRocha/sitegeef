# QA local — visibilidade pública de músicas

**Data:** 23/12/2026  
**Escopo:** listagem pública, páginas por slug e APIs de sessão/exibição.

## Regras verificadas

- Listas e buscas públicas retornam somente músicas com status `ativa`.
- Slugs de rascunhos e músicas inativas não retornam conteúdo nem metadata.
- Sessões encerradas não carregam a música vinculada para o cliente.
- Sessões ativas vinculadas a músicas em rascunho/inativas retornam música nula.
- Observações internas são removidas das músicas enviadas ao público, mesmo
  quando a letra e os demais dados estão publicados.
- Busca pública não consulta observações internas nem permite inferir seu
  conteúdo pela presença de uma música nos resultados.
- As APIs de exibição mantêm `Cache-Control: no-store`.

## Evidência local

- `npx vitest run tests/musicas-public-visibility.test.ts` — 1 arquivo e 5
  testes aprovados.
- `npm run type-check` — aprovado.

Os testes usam fixtures em memória e não acessam o Supabase remoto.
