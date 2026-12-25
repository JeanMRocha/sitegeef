# OAI-PMH da Biblioteca GEEF

## Objetivo

Manter o provedor OAI-PMH público e eficiente, com metadados do catálogo
allowlisted, identificação do repositório barata e paginação retomável.

## Quando usar

Ao alterar `/api/biblioteca/oai-pmh`, os metadados disseminados, filtros,
tokens de retomada ou consultas públicas do catálogo.

## Padrões

- `Identify` precisa somente do menor datestamp e de um UUID de exemplo. Consulte
  `obras` com `catalogo_livros` filtrado para publicação e visibilidade pública,
  ordene por `atualizado_em` ascendente com nulos primeiro e por UUID para
  desempate, e limite a uma linha. Cacheie esse resultado por 60 segundos. Não
  carregue o dataset de `ListRecords` para montar `Identify`.
- Um erro na consulta de metadados de identificação deve resultar em 503. Não
  transforme falha de banco em catálogo vazio nem em resposta de sucesso com
  valor de fallback.
- `GetRecord` e consultas identificadas devem validar o UUID/repositório antes
  de consultar a obra correspondente. `ListRecords` e `ListIdentifiers` só
  publicam obras ativas e visíveis no OPAC.
- Escape XML todo conteúdo bibliográfico. Preserve os limites de URL/corpo,
  limite de saída, paginação de 100 itens e assinatura HMAC dos tokens.
- O crosswalk OAI contém somente dados públicos; não inclua associados,
  circulação, fornecedores, valores financeiros ou anexos privados.

## Verificação

- Cobrir o formato XML e os verbos em `tests/biblioteca-oai-pmh.test.ts` e
  `tests/biblioteca-oai-pmh-route.test.ts`.
- Confirmar a query mínima de `Identify` em
  `tests/biblioteca-oai-identify-query.test.ts` e os filtros RLS/datestamp no
  PostgreSQL local.
- Validar o endpoint somente com o runtime e Supabase Docker locais antes de
  afirmar comportamento de produção.
