# Campos bibliográficos personalizados

A Biblioteca pode criar campos para dados que variam conforme a realidade do
acervo e ainda não têm coluna própria no catálogo. O desenho adapta o recurso de
campos do SLiMS e mantém as definições e valores em entidades próprias, sem
adicionar colunas SQL configuráveis.

## Definir campos

Em **Administração → Biblioteca → Cadastros do catálogo → Campos personalizados**,
crie campos de texto, número, data, URL, lista de opções ou sim/não. Uma lista
aceita de 2 a 50 opções, uma por linha. O campo pode ser exibido no OPAC ou ficar
interno. Campos e valores são limitados; a Biblioteca pode desativar ou ocultar
um campo, preservando seus dados. Depois de criado, tipo e opções ficam fixos.
Para mudar a estrutura, crie outro campo e desative o anterior.

## Informar valores por obra

Abra **Editar obra → Campos personalizados**. Campos ativos são editáveis e os
inativos permanecem preservados sem aparecer nesse formulário. A gravação valida
tipos, opções cadastradas, URLs HTTP/HTTPS e tamanho no servidor e numa RPC
transacional. Um valor inválido mantém os dados anteriores.

Campos públicos aparecem na ficha do OPAC. Valores de campos públicos também
participam da busca geral. Campos internos não são retornados pela RLS pública
nem entram na busca. A Livraria e outros perfis não podem manter definições ou
gravar valores.

## Validação local e limites

A migration `20261223020000_catalogo_campos_personalizados.sql` está
`prepared_local`. O replay Docker aplicou as 93 migrations; `npm run
db:local:test-rls` passou para escrita por Biblioteca, leitura pública
limitada, busca, bloqueio da Livraria e rejeição atômica de valor inválido.
No navegador local, o fixture Bibliotecário criou campos público e interno,
salvou valores na obra QA, encontrou o valor público pela busca e confirmou
que o valor interno não aparece nem é pesquisável. O fluxo não gerou erros de
página. A migration seguinte completa a coluna JSON dos campos personalizados
no intercâmbio CSV: o teste SQL confirma importação e não sobrescrita, e os
testes unitários verificam parsing e exportação de valores públicos e internos.
`npm run type-check` e `npm test` passaram (244 testes). Os registros
temporários de QA foram removidos. Nenhuma migration foi aplicada ao projeto
Supabase remoto.

O CSV de bibliografia exporta campos ativos na coluna `campos_personalizados`,
incluindo os internos por ser uma operação administrativa, junto com edição,
ano de publicação e descrição física. Na importação, as
chaves são nomes de campos ativos da Biblioteca e os valores precisam passar
pela validação de tipo e opções configuradas; campos desconhecidos ou inativos
rejeitam a operação. Valores só são gravados para obras novas, sem sobrescrever
obras existentes. Não altere o tipo ou as opções de um campo com valores
cadastrados; use um campo novo para manter o histórico coerente.

## Referência SLiMS

O código oficial do SLiMS carrega campos customizados no formulário de
Bibliografia e mantém um registro `biblio_custom`; a lista de campos é
configurável. Veja o [formulário de Bibliography](https://github.com/slims/slims9_bulian/blob/master/admin/modules/bibliography/index.php),
o [schema de instalação](https://github.com/slims/slims9_bulian/blob/master/install/tables.php)
e as [notas de versão](https://github.com/slims/slims9_bulian/blob/master/changes.txt).
