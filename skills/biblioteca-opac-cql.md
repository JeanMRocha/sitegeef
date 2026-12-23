# Busca booleana CQL no OPAC GEEF

## Objetivo

Definir a consulta booleana de catálogo público adaptada à arquitetura do GEEF,
com gramática pequena, limites explícitos e autorização restrita no PostgreSQL.

## Quando usar

Ao evoluir `/biblioteca/livros`, o parser CQL, a RPC pública do catálogo ou os
testes de segurança da busca.

## Padrão

- Parser em `lib/biblioteca/public-cql.ts`; AST discriminada e allowlist de
  índices bibliográficos, sem interpolar SQL.
- Limites atuais: 500 caracteres na expressão, oito termos, profundidade cinco
  para parênteses, 120 caracteres por valor e escapes somente para aspas e
  barra invertida em frases.
- Operadores: `AND`, `OR`, `NOT` binário; `AND` precede `OR` e parênteses
  agrupam expressões.
- A migration `20261224490000_biblioteca_opac_busca_cql.sql` valida novamente
  AST, nós, campos, limites e profundidade. A RPC paginada só concede execução
  a `service_role`, chamado pelo servidor da aplicação.
- Reutilizar `biblioteca_buscar_catalogo_visivel_avancada` para termos e sempre
  limitar a paginação a obras ativas e `opac_visivel = true`.
- Cobrir sintaxe/limites em Vitest e operadores, visibilidade e ACL em
  `tests/sql/biblioteca-opac-cql.sql`; aplicar e testar apenas no Docker local.

## Considerações

O campo CQL substitui os filtros convencionais quando preenchido. Não ampliar a
allowlist nem conceder a RPC CQL a `anon`/`authenticated` sem rever limites,
consulta SQL e testes de privilégio.
