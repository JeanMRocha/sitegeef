# Autoridades e cadastros de referência do catálogo

Detalhes de obras são consultáveis pela equipe com acesso de leitura. Edição
de obra, manutenção de assuntos/campos/identificadores/marcadores e criação ou
edição de exemplares exigem `pode_biblioteca_operar`; os subfluxos também
protegem a abertura direta de suas rotas.

## Modelo implantado localmente

- `catalogo_autores`, `catalogo_editoras` e `catalogo_assuntos` guardam valores
  controlados ligados ao registro bibliográfico compartilhado por Biblioteca e
  Livraria.
- `catalogo_assunto_relacoes` registra assunto mais amplo, termo relacionado,
  termo equivalente e ver também. Referências cruzadas são simétricas, enquanto
  a hierarquia é direcional e rejeita ciclos. No OPAC, o papel anônimo lê apenas
  equivalências entre assuntos ativos; a Livraria não lê nem altera essas
  relações.
- `catalogo_livro_assuntos` permite atribuir até 50 assuntos ativos a uma obra,
  mantendo um principal para os formulários, relatórios e importações legados.
  Novas obras e alterações no campo de categoria também mantêm essa associação.
- `catalogo_locais_publicacao` mantém lugares de publicação controlados, ligados
  a `catalogo_livros.local_publicacao_id`; o rótulo sincronizado é usado no
  OPAC e no intercâmbio CSV.
- `biblioteca_fornecedores` normaliza o fornecedor dos exemplares e das
  assinaturas de periódicos; os textos legados permanecem sincronizados para
  os relatórios existentes e para o CSV.
- `catalogo_livro_autores` permite vários créditos por livro e registra ordem e
  papel. O campo textual legado `autor` é mantido como autor principal para
  compatibilidade com a busca, relatórios e formulários existentes.
- A edição da obra permite atribuir vários assuntos e marcar o principal. O
  OPAC mostra todos os assuntos ativos, busca por qualquer assunto atribuído e
  encontra obras pelo termo equivalente associado a um assunto do catálogo.
- `biblioteca_localizacoes` normaliza o local físico. Cada exemplar mantém o
  texto legado `localizacao` junto de `localizacao_id`.
- `catalogo_tipos_materiais`, `catalogo_colecoes`, `catalogo_idiomas` e
  `catalogo_series`
  normalizam tipo, coleção, idioma e série da obra, mantendo os campos textuais de
  compatibilidade. Idiomas e séries são mantidos pela Biblioteca e consultados
  pela Livraria.
- `catalogo_identificadores` armazena ISBN/ISSN secundários, DOI, OCLC, códigos
  de barras e identificadores institucionais, com valor normalizado e único por
  tipo.
- `catalogo_marcadores` define marcadores locais com URL pública opcional;
  `catalogo_livro_marcadores` vincula vários marcadores a cada obra. O fluxo está
  detalhado em `docs/BIBLIOTECA_MARCADORES.md`.
- `catalogo_campos_personalizados` guarda definições tipadas e
  `catalogo_livro_campos_personalizados` guarda valores por obra, incluindo a
  política de exibição no OPAC. Veja `docs/BIBLIOTECA_CAMPOS_PERSONALIZADOS.md`.
- `biblioteca_situacoes_exemplares` mantém os códigos de situação do exemplar,
  os nomes exibidos, o bloqueio de empréstimo e a regra para ignorar o inventário.
  Os estados transacionais `emprestado` e `reservado` são atualizados pelos
  fluxos de circulação. A manutenção fica em **Cadastros do catálogo → Situações
  dos exemplares**.

## Conciliação e escrita

A migration cria autoridades únicas ignorando diferenças de caixa e espaços
externos, liga os registros já existentes e preserva os textos antigos. Gatilhos
sincronizam referências quando o catálogo compartilhado ou exemplar é incluído
ou editado, inclusive nos dados de QA importados depois da migration. O papel
Biblioteca mantém os cadastros; Biblioteca e Livraria podem consultá-los. RLS
nega escrita direta à Livraria.

## Manutenção administrativa

Em **Administração → Biblioteca → Cadastros do catálogo**, a equipe da
Biblioteca cria autores, editoras, assuntos/categorias, locais de publicação,
fornecedores, localizações, tipos de material, coleções, idiomas e séries. Itens
referenciados podem ser desativados e reativados; não há exclusão física. A
Livraria pode consultar autoridades ao vincular o catálogo compartilhado, mas
suas ações de cadastro são recusadas pelo controle de acesso da aplicação e
pelo RLS do banco.

Os formulários de criar e editar obra agora selecionam um ou mais autores, uma
editora e um assunto. O primeiro autor é sincronizado com o campo legado de
autor principal. Os outros créditos ficam na relação `catalogo_livro_autores`.
O endpoint transacional valida que as autoridades existem e estão ativas e
propaga os valores principais para a obra e catálogo compartilhado.

Os formulários de criar e editar exemplar selecionam uma localização física.
Localizações antigas que tenham sido desativadas continuam visíveis no
formulário do exemplar que as utiliza, para evitar remoção acidental do vínculo.

Na edição da obra, **Identificadores bibliográficos** permite incluir e remover
IDs alternativos. A busca pública encontra esses valores e o catálogo público
os exibe. O ISBN principal permanece no campo já existente.
Situações próprias podem ser criadas, renomeadas, desativadas e reativadas. Uma
situação pode bloquear empréstimos e/ou ser ignorada no inventário. Códigos são
imutáveis e não são apagados enquanto existem exemplares ligados. Códigos
controlados pela circulação não podem ser escolhidos na importação nem editados
manualmente; a API e as RPCs aplicam as mesmas regras do formulário.
Os formulários de obra também selecionam tipo de material, coleção, idioma,
série e local de publicação. A ficha pública do catálogo mostra esses dados
quando informados. O QA local recria tipos e idiomas básicos depois de importar
o snapshot sanitizado.

Classificação e número de chamada também são gravados por obra, sem impor
DDC, CDU ou uma regra local específica. Os valores são validados no servidor e
no banco, aparecem no OPAC e entram no CSV bibliográfico.

Na lista administrativa do acervo, **Exportar bibliografia CSV** gera uma linha
por obra com autores ordenados e seus papéis, autoridades principais,
identificadores alternativos, campos personalizados ativos, dados editoriais,
local de publicação e códigos dos exemplares vinculados.
**Exportar exemplares CSV** gera uma linha por cópia, com código, obra, estado,
conservação, localização, origem e metadados de aquisição (fornecedor, pedido,
datas, fatura e valor em reais). A exportação inclui todas as páginas, usa
UTF-8 com BOM, neutraliza fórmulas de planilha e exige acesso à Biblioteca.
Ela é uma saída de intercâmbio; a importação bibliográfica aceita os dados
editoriais e o local de publicação; a importação de exemplares aceita os dados
de aquisição. Valores inválidos abortam a transação. O valor de aquisição não
gera movimentação no razão financeiro.

A lista administrativa preserva busca por título, autor e ISBN e oferece
ordenação crescente ou decrescente por título, ISBN, quantidade de exemplares e
data de atualização do registro bibliográfico. A consulta calcula contagem e
paginação no banco e exige permissão de consulta da Biblioteca.

Não execute remoções em massa para corrigir grafias. A curadoria deverá mesclar
autoridades duplicadas com auditoria e preservar relacionamentos antes de
desativar registros antigos.

## Verificação local

`npm run db:local:prepare`, `npm run db:local:reset`,
`npm run db:local:import` e `npm run db:local:test-rls` verificam a migration,
backfill, referências de dados importados, permissão da Biblioteca e bloqueio
de escrita da Livraria. A importação local recria as cinco situações de sistema
depois de preparar as contas sintéticas. O manifesto permanece `prepared_local`;
nenhuma migration remota foi aplicada.
