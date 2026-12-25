# QA — Busca aproximada do OPAC

## Entrega

A busca simples do catálogo tolera erros de digitação em título, autor, editora,
categoria, ISBN, idioma, série, assuntos, termos equivalentes, identificadores e
campos personalizados públicos. O PostgreSQL usa o operador `%` e índices GIN
trigram existentes; a similaridade final precisa ser de pelo menos `0.42`.
Termos com menos de quatro caracteres e entradas contendo `%`, `_` ou `\` não
entram no caminho aproximado. A função continua `SECURITY INVOKER`; a consulta
respeita RLS e não precisa alterar configurações privilegiadas da extensão.

## Evidências locais

- Migration `20261224180000_biblioteca_opac_busca_aproximada.sql` aplicada ao
  Supabase Docker local.
- `npm run db:local:test-rls`: aprovado; a grafia `Acervo sintitico de QA`
  encontra a obra sintética tanto na busca avançada quanto na paginação do OPAC.
- O mesmo teste confirma que `%` continua literal e que a chamada anônima não
  acessa a listagem administrativa.
- Testes Vitest direcionados: 7 testes de OAI-PMH aprovados; não há módulo
  unitário isolado para a função SQL de busca.
- `npm run type-check`: aprovado.

O banco remoto não foi consultado nem alterado. O limiar e a busca foram
validados apenas no Supabase Docker local com fixtures sintéticas.
