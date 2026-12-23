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
  para parênteses e 120 caracteres por valor. Dentro de frases, a barra
  invertida escapa o caractere seguinte; uma barra final é inválida.
- CQL aceita termos sem índice nem relação; eles usam `cql.serverChoice` e
  `=`. Os booleanos `AND`, `OR` e `NOT` binário têm precedência igual e são
  avaliados da esquerda para a direita; parênteses alteram a ordem.
- Relações suportadas: `=`, `==`, `=/string`, `any`/`cql.any`, `all`/`cql.all`,
  `adj`/`cql.adj` e `exact`/`cql.exact`; `any` expande palavras com OR e `all` com AND no índice
  escolhido. `exact` compara o campo completo sem diferenciar maiúsculas e
  minúsculas, removendo espaços externos; `==` e `=/string` usam a mesma comparação e
  curingas são literais.
- `all/windowSize=N` e `cql.all/windowSize=N` aceitam de duas a oito palavras
  simples e exigem que todas ocorram no mesmo valor do índice, dentro de uma
  janela de N palavras (N entre 1 e 20). Valores com pontuação, outras relações
  com modificadores e modificadores repetidos são rejeitados.
- `adj`/`cql.adj` exigem palavras consecutivas e na ordem da frase, todas no
  mesmo valor do índice; aceita de uma a oito palavras simples.
- `prox` é operador booleano e aceita termos simples de uma palavra no mesmo
  índice. A unidade é `word`; distância padrão é `<=1`, sem ordem. `ordered`
  exige a sequência consultada, e `distance` aceita comparação CQL com valor
  de 0 a 20. Campos diferentes, frases, unidades adicionais, containers,
  modificadores adicionais de proximidade e context sets arbitrários não são
  suportados.
- Atribuições locais `>prefix="URI"` aceitam somente os identificadores
  Dublin Core `info:srw/cql-context-set/1/dc-v1.1`, Bath
  `http://zing.z3950.org/cql/bath/2.0/` e Bibliographic
  `info:srw/cql-context-set/1/bib-v1`. Prefixo `cql` é reservado, prefixos
  repetidos e namespaces desconhecidos são rejeitados; atribuição sem nome
  configura o context set padrão para índices explícitos. Prefixos customizados
  resolvem índices e chaves de `sortBy` para uma allowlist canônica. O subset
  Bib mapeia títulos, nomes e assuntos para title, series, author e subject;
  `bib.edition`, `bib.dateIssued`, `bib.classification` e `bib.originPlace`
  consultam campos do catálogo; `dc.type` consulta o tipo de recurso. `bib.genre`
  e índices sem campo local equivalente são rejeitados.
- `sortBy` aceita de um a três índices distintos entre `title`/`dc.title`,
  `author`/`creator`/`dc.creator`, `publisher`/`dc.publisher`,
  `language`/`dc.language` e `series`/`dc.series`; cada chave pode usar
  `/sort.ascending` ou `/sort.descending`. Valores ausentes ficam no fim;
  título e UUID resolvem empates. O PostgreSQL aplica as chaves antes da
  paginação global.
- As migrations `20261224490000_biblioteca_opac_busca_cql.sql`,
  `20261224491000_biblioteca_opac_cql_exact.sql` e
  `20261224492000_biblioteca_opac_cql_sort_multi.sql` e
  `20261224493000_biblioteca_opac_cql_prox_word.sql` e
  `20261224494000_biblioteca_opac_cql_all_window.sql` e
  `20261224495000_biblioteca_opac_cql_adj.sql` e
  `20261225070000_biblioteca_opac_cql_sort_language_series.sql` e
  `20261225090000_biblioteca_opac_cql_campos_editoriais.sql` e
  `20261225100000_biblioteca_opac_cql_tipo_local.sql` validam AST, nós, campos,
  relações, sort keys, proximidade, limites e profundidade. A RPC paginada só
  concede execução a `service_role`, chamada pelo servidor da aplicação.
- Reutilizar `biblioteca_buscar_catalogo_visivel_avancada` para índices que ela
  cobre; edição, ano, classificação, local de publicação e tipo de recurso usam
  comparações SQL explícitas sobre a allowlist fixa. Sempre limitar a busca e a paginação a obras ativas e
  `opac_visivel = true`.
- Cobrir sintaxe/limites em Vitest e operadores, visibilidade e ACL em
  `tests/sql/biblioteca-opac-cql.sql`; aplicar e testar apenas no Docker local.

## Considerações

O campo CQL substitui os filtros convencionais quando preenchido. Não ampliar a
allowlist nem conceder a RPC CQL a `anon`/`authenticated` sem rever limites,
consulta SQL e testes de privilégio.

Referência de sintaxe: [OASIS CQL 1.2, seções 3.2, 3.3 e 3.7](https://docs.oasis-open.org/search-ws/searchRetrieve/v1.0/searchRetrieve-v1.0-part5-cql.html).
