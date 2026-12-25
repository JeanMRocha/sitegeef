# Busca do catálogo por candidatos

## Objetivo

Reduzir o custo de busca do OPAC quando a correspondência principal está em
campos relacionados ao catálogo, sem percorrer todos os livros e executar
subconsultas correlacionadas para cada linha.

## Quando usar

Use ao alterar `biblioteca_buscar_catalogo_avancada` ou adicionar um novo campo
de busca na Biblioteca.

## Padrão

- Gere IDs candidatos por origem de busca com `UNION`: campos da obra, assuntos
  atribuídos, equivalências, identificadores e campos personalizados públicos.
- Exija obra ativa nos ramos que partem das tabelas relacionadas.
- Para busca sem termo geral, mantenha os filtros explícitos de título, autor,
  editora, assunto, ISBN, idioma e série sem gerar uma lista completa de IDs.
- Deixe as opções de exposição pública no ramo do campo personalizado.
- Para comparar nomes normalizados de assunto, use `lower(nome) LIKE
  lower(pattern)` com índice GIN em `lower(nome)`; preserve o escape de `%`, `_`
  e barra invertida.
- Preserve as condições de fuzzy matching, o limiar e os filtros posteriores
  ao conjunto de candidatos.

## Verificação

Execute `npm run db:local:test-rls` para conferir os fluxos funcionais e
`npm run db:local:benchmark-opac` para medir mediana e p95 em 20 mil registros
sintéticos revertidos por transação. Consulte
`docs/QA_BIBLIOTECA_BUSCA_ESCALA.md`; a carga sintética não representa o acervo
real nem define SLA de produção.

## Limites

O catálogo público também restringe obras visíveis e pagina resultados em outra
função SQL. Não remova esses filtros ao otimizar a consulta avançada. Benchmark
de produção depende de volume e distribuição reais do acervo.
