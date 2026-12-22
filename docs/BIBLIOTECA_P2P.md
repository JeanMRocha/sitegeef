# P2P de catálogo — compatibilidade SLiMS

## Objetivo

Permitir que instalações SLiMS 9 Bulian consultem e revisem registros públicos
do GEEF pelo fluxo Copy Cataloging / P2P Service.

## Protocolo recebido

O SLiMS pesquisa no endereço base configurado com
`index.php?resultXML=true&search=Search&page=1&keywords=...`. Os filtros
`title`, `author` e `isbn` também são aceitos. A resposta é uma coleção MODS com
namespace SLiMS, contagem total, página e até vinte registros. Os detalhes são
consultados em `index.php?p=show_detail&inXML=true&id=...`.

Os IDs expostos são aliases decimais estáveis derivados por SHA-256 do ID local.
O GEEF nunca publica seus UUIDs nesse protocolo. Uma colisão é recusada; o
servidor não retorna outro registro por aproximação. O parser legado do SLiMS
converte o atributo numérico do registro em ID para a consulta de detalhes.

## Privacidade

São exportados somente campos bibliográficos públicos: título, autor, ISBN,
editora, edição, publicação, descrição física, idioma, classificação, chamada
e assuntos. A resposta não contém UUID, disponibilidade ou códigos de exemplar,
dados de associação, arquivos digitais, URL privada nem campos internos.

O endpoint é somente leitura e usa a mesma consulta pública do OPAC. O modo de
receber consultas P2P de terceiros está implementado; o modo de pesquisar
servidores P2P externos pelo GEEF ainda depende do cadastro administrativo de
fontes e do cliente seguro de saída.

## Verificação

`tests/biblioteca-slims-p2p.test.ts` valida MODS XML, o namespace de paginação,
IDs estáveis, consulta por campo, consulta de detalhe e a ausência de
identificadores de exemplar e documento digital. O contrato foi comparado com
`admin/modules/bibliography/p2p.php`, `lib/contents/show_detail.inc.php` e
`lib/SearchEngine/DefaultEngine.php` do SLiMS 9 Bulian.
