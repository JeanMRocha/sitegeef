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
O alias fica em uma coluna gerada e indexada; consultar um detalhe não carrega o
catálogo inteiro. O GEEF nunca publica seus UUIDs nesse protocolo. Uma colisão é
recusada; o servidor não retorna outro registro por aproximação. O parser
legado do SLiMS converte o atributo numérico do registro em ID para a consulta
de detalhes.

## Privacidade

São exportados somente campos bibliográficos públicos: título, autor, ISBN,
editora, edição, publicação, descrição física, idioma, classificação, chamada
e assuntos. A resposta não contém UUID, disponibilidade ou códigos de exemplar,
dados de associação, arquivos digitais, URL privada nem campos internos.

O endpoint é somente leitura e usa a mesma consulta pública do OPAC.
URLs acima de 8 KiB são recusadas antes de interpretar filtros ou consultar o
catálogo.

## Consulta de servidores externos

Bibliotecários podem manter fontes em `/admin/biblioteca/catalogo-remoto`.
Cada registro guarda nome e URL base; a equipe pode ativar ou desativar uma
fonte sem perder o cadastro. A pesquisa fala com o endpoint
`index.php?resultXML=true&search=Search&page=1` e permite filtrar palavras-chave,
título, autor ou ISBN. Os resultados são uma prévia; só entram no catálogo do
GEEF depois da revisão e confirmação no formulário de criação da obra.
Quando o registro MODS anuncia uma capa ou arquivos digitais, a prévia mostra
essa disponibilidade e os nomes/tipos dos arquivos. O GEEF não baixa nem
publica conteúdo da fonte automaticamente. Um operador deve confirmar os
direitos e anexar arquivos autorizados pelo fluxo privado do acervo digital.

O cadastro aceita HTTPS na porta 443, sem credenciais, query ou fragmento, e
exige que todos os endereços DNS resolvidos sejam públicos. Cada consulta repete
a validação DNS e fixa a conexão a um dos IPs aprovados, preservando SNI/TLS do
host; não segue redirecionamentos. O cliente limita resposta a 1 MB, tempo a
oito segundos, pesquisa a 100 caracteres e exibição a dez obras. XML inválido,
DTD/entidades, ID fora do formato esperado e host resolvendo para rede privada
são recusados. As regras protegem contra destinos internos, DNS rebinding,
redirecionamentos e respostas excessivas, riscos relevantes para integração
P2P.

## Armazenamento e acesso

`biblioteca_servidores_p2p` guarda as fontes. A equipe de consulta pode usar os
servidores cadastrados; criar ou ativar/desativar fontes exige
`pode_biblioteca_operar`. RLS e Server Actions verificam a permissão efetiva.
A migration `20261223280000_biblioteca_servidores_p2p.sql` está
marcada `prepared_local` e deve ser validada no banco local antes de qualquer
implantação remota. `npm run db:local:test-p2p-rls` verifica leitura e escrita
permitidas à Biblioteca e nega acesso à Livraria com claims sintéticas.

## Verificação

`tests/biblioteca-slims-p2p.test.ts` valida MODS XML, o namespace de paginação,
IDs estáveis, consulta por campo, busca indexada de detalhe e a ausência de
identificadores de exemplar e documento digital. `tests/biblioteca-slims-p2p-client.test.ts`
valida URL, filtros, mapeamento MODS, disponibilidade de capa/arquivos digitais
e bloqueio de XML inválido. Os metadados de arquivo não incluem a URL remota e
não iniciam transferências. O contrato foi comparado com
`admin/modules/bibliography/p2p.php`, `lib/contents/show_detail.inc.php` e
`lib/SearchEngine/DefaultEngine.php` do SLiMS 9 Bulian.

A coluna e o índice do alias são criados pela migration
`20261224410000_biblioteca_indice_slims_p2p.sql`, preparada e testada no banco
Docker local; ainda não foi aplicada ao Supabase remoto.
