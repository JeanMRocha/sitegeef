# Ficha bibliográfica MODS XML

O catálogo público oferece um registro bibliográfico MODS individual em
`/api/biblioteca/mods/<id-da-obra>`. A página pública de cada obra apresenta o
link **Ficha MODS XML** para baixar esse registro. O formato usa o namespace
MODS 3.8 (`http://www.loc.gov/mods/v3`).

## Metadados exportados

O crosswalk inclui título, autores normalizados e seus papéis (autor,
organizador, tradutor, ilustrador e editor), tipo de recurso, ISBN e
identificadores bibliográficos, editora, local e data de publicação, edição,
descrição física, idioma, sinopse, assuntos, classificação, localização e data
da última alteração catalográfica. Campos vazios são omitidos. Textos são
limitados, caracteres XML inválidos são removidos e conteúdo é escapado antes
da serialização. Se não houver relação normalizada ativa, usa o autor principal
mantido no catálogo legado.

Os papéis textuais são emitidos em `roleTerm` com autoridade `marcrelator`,
conforme a orientação MODS da Library of Congress para nomes e papéis
[associados ao recurso](https://www.loc.gov/standards/mods/v3/name.html).

## Publicação e limites

- A rota só carrega uma obra ativa e visível no OPAC; uma ID inválida, oculta ou
  inexistente retorna 404.
- A ficha contém apenas metadados bibliográficos publicados. Não exporta cópias,
  situação de empréstimo, identificadores internos de exemplares, nem nomes ou
  caminhos de anexos digitais.
- Cada campo é limitado a 2.000 caracteres, são exportados até 20 assuntos e 20
  identificadores, e a resposta não pode ultrapassar 128 KB.
- Erros do catálogo retornam 503 sem revelar detalhes internos. Respostas têm
  `nosniff`; sucessos usam cache público de 60 segundos e erros não são
  armazenados em cache.

## QA

`tests/biblioteca-mods-xml.test.ts` valida XML, crosswalk, escape, minimização e
limites. `tests/biblioteca-mods-route.test.ts` valida conteúdo e cabeçalhos,
IDs inválidas, registros ocultos/inexistentes e falha do catálogo. O smoke
`npm run qa:local:library-module` confere a ficha pública e tenta acessar uma
obra oculta diretamente.
