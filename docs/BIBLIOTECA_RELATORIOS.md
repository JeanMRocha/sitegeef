# Relatórios da Biblioteca

## Filtros do relatório

Em **Administração → Biblioteca → Relatórios**, escolha a data inicial e final
para limitar os empréstimos em aberto e atrasados pela data de retirada. O
filtro é inclusivo nas duas pontas. **Localização** limita exemplares e listas
de circulação; **assunto/categoria** limita obras, exemplares e circulação por
qualquer assunto vinculado à obra, inclusive assuntos secundários.
Localização e assunto podem ser combinados. Sem seleção, são usados todos os
registros disponíveis.

As tabelas resumidas exibem até 200 empréstimos. **Ver lista completa** abre a
consulta paginada em `/admin/biblioteca/relatorios/emprestimos`, com filtro de
atrasados ou em aberto, busca por nome/e-mail da pessoa, título da obra ou
código do exemplar, período de retirada, localização e assunto. A consulta
mostra 25 registros por página e mantém os filtros ao navegar; termos muito
amplos pedem refinamento para evitar consulta excessiva. Ao abrir a lista pelo
relatório, os filtros de período, localização e assunto são preservados.
O endpoint `/api/admin/biblioteca/circulacao` exporta todos os resultados
correspondentes em blocos de 1.000, até 100.000 por solicitação. Ele neutraliza
fórmulas de planilha e exige permissão de consulta da Biblioteca.
Todas as exportações CSV da Biblioteca usam teto de 100 mil linhas de dados e
25 MB por arquivo. A API recusa saídas maiores com HTTP 413, mantém `no-store`
e envia `X-Content-Type-Options: nosniff`.

Os cartões de **acervo e circulação** respeitam assunto e localização; o
período restringe somente os empréstimos. Reservas, associações ativas e multas
pendentes aparecem em um bloco separado de **indicadores gerais atuais**, sem
filtros dimensionais. O CSV usa o mesmo conjunto de filtros para os cartões de
acervo e as linhas detalhadas de empréstimos; os indicadores gerais continuam
identificados como totais sem filtro. Campos textuais são escapados e fórmulas
de planilha são neutralizadas.

Em **Agregar por**, escolha assunto/categoria, tipo de material, coleção,
idioma, série, classificação bibliográfica, localização ou situação do exemplar. A tabela informa obras e
exemplares por grupo, respeitando os filtros de localização e assunto. O
período afeta empréstimos, não o acervo físico. A agregação acompanha CSV,
impressão e definição pessoal salva.

O conjunto **Tendências mensais de circulação** mostra retiradas e devoluções
no mês em que cada evento ocorreu, com meses sem movimento mantidos em zero.
Localização e assunto/categoria filtram os dois indicadores. As datas aplicadas
às tendências correspondem à data de cada evento; nas listas de empréstimos em
aberto/atrasados, o mesmo período continua sendo a data de retirada. Sem período
informado, a tendência mostra os últimos 12 meses; períodos escolhidos podem
abranger até 60 meses. A tabela aparece na tela, no CSV e na versão para
impressão e pode ser incluída ou removida das definições salvas.

## Impressão e PDF

Use **Baixar PDF** para gerar um arquivo paginado no servidor com os filtros,
indicadores e conjuntos selecionados. A exportação mantém a permissão de
consulta da Biblioteca, limita a 10 mil linhas e 25 MB e envia o arquivo como
privado e sem cache. **Versão para impressão** continua disponível para abrir
uma página consolidada com todas as linhas de empréstimo; no diálogo do
navegador, escolha uma impressora ou **Salvar como PDF**. O CSV continua
disponível para processamento dos dados.

## Definições salvas

Em **Relatórios salvos**, salve os filtros aplicados com um nome e reutilize-os
depois pelo botão **Executar**. Cada definição é privada para o bibliotecário
que a criou. A camada do banco também exige acesso à Biblioteca e valida os
campos permitidos. Filtros salvos incluem período, localização, assunto,
agregação, datasets, métricas e fórmulas pessoais.

## Composição de datasets

O construtor permite escolher quais conjuntos entram na visualização, impressão
e exportação CSV: **Acervo e circulação**, **Indicadores gerais atuais**,
**Empréstimos atrasados**, **Empréstimos em aberto**, **Tendências mensais de
circulação**, **Circulação conforme estado da associação**, **Financeiro da
circulação**, **Inventário do acervo** e **Assinaturas e fascículos**. O conjunto de associação usa o último estado e as datas de
vigência auditadas até a retirada, e detalha empréstimos, pessoas, devolvidos,
abertos e atrasados. Movimentos anteriores ao marco de ativação da captura de
estados aparecem como histórico indisponível; o relatório não substitui a regra
de elegibilidade.
O conjunto financeiro agrega geração e pendência pela data de criação da multa e
recebimentos pela data do movimento no razão. Período, localização e assunto
seguem os vínculos de origem descritos na seção financeira. A seleção acompanha os
filtros na URL e pode ser guardada na definição pessoal. Definições anteriores,
sem a chave `datasets`, continuam exibindo todos os conjuntos. O banco aceita
somente os dez identificadores previstos, e o CSV inclui apenas as métricas
e linhas dos conjuntos escolhidos.

## Assinaturas e fascículos

O conjunto **Assinaturas e fascículos** consolida por fornecedor assinaturas,
fascículos previstos ou recebidos, pendentes, atrasados, taxa de recebimento e
atraso médio/mediano. O período usa a data prevista. A tabela acompanha tela,
CSV, PDF, impressão e definições salvas. Não inclui custo, mensalidade ou dado
pessoal. A consulta reaproveita a RPC protegida do Serial Control e exige
permissão de consulta da Biblioteca.

## Aquisições — resumo operacional

O conjunto **Aquisições (resumo operacional)** agrupa pedidos por situação e
apresenta quantidade de pedidos, linhas, itens solicitados e itens recebidos.
O período usa a data de criação do pedido. Tela, CSV, PDF, impressão e
definições salvas compartilham os mesmos filtros. O resumo omite fornecedor,
preços, valores, orçamento e dados pessoais; as regras financeiras e seus
mapeamentos permanecem no módulo Financeiro e não são inferidos por este
relatório. A RPC só autoriza a permissão de consulta da Biblioteca.

## Financeiro da circulação

Selecione **Financeiro da circulação** para cruzar multas com lançamentos do
razão. O resumo informa multas geradas e seu valor pela data de criação,
quantas seguem pendentes, o saldo aberto dessas multas e os recebimentos
conciliados pela data do lançamento financeiro. Localização e assunto filtram os dois lados pelo
empréstimo que originou a multa. O relatório não expõe nomes nem detalhes de
pagamento; o CSV e a impressão carregam os mesmos totais.

O resumo soma cada movimento de pagamento, incluindo parcelas, com origem
`biblioteca` e tipo `pagamento_multa_biblioteca`; os recebimentos integrais
anteriores à mudança continuam incluídos. A função de banco verifica a
permissão da Biblioteca e a definição salva permite esse conjunto. A
classificação contábil continua sob
responsabilidade do módulo Financeiro, em **Integração financeira da
Biblioteca**.

## Inventário do acervo

Selecione **Inventário do acervo** para consultar, por estado da sessão, a
quantidade de inventários e de exemplares esperados, localizados, não
localizados, extras e pendentes. O filtro de período usa a data de início da
sessão. Os filtros de localização e assunto/categoria selecionam sessões pelo
escopo gravado quando o inventário foi iniciado; eles não reclassificam uma
sessão global por dados atuais do exemplar. Sessões em andamento mantêm códigos
pendentes no resumo. Uma ausência continua sendo apenas uma divergência a
revisar: o relatório nunca apaga nem muda a situação de um exemplar.

O resumo não inclui título livre, operador, pessoa, código ou observação da
sessão. O mesmo conjunto agregado aparece na tela, CSV, PDF e impressão, sob a
permissão de consulta da Biblioteca. A RPC valida a permissão e o período; as
definições salvas aceitam o identificador `inventario`.

Dentro dos conjuntos de acervo e indicadores gerais, cada métrica numérica
também pode ser selecionada. A definição salva guarda essa seleção; o CSV e a
impressão exibem só as métricas escolhidas. Os IDs vêm de um catálogo fixo
validado pelo servidor e pelo banco. O catálogo inclui três
indicadores derivados: disponibilidade (exemplares disponíveis / total de
exemplares), proporção de exemplares reservados e proporção de empréstimos
atrasados sobre empréstimos em aberto. São arredondados para uma casa decimal;
denominador zero produz 0%. É permitido salvar uma
composição sem cartões numéricos; definições antigas sem a chave `metrics`
continuam selecionando todas as métricas existentes.

Fórmulas pessoais aceitam até cinco expressões com identificadores de métricas
do catálogo, operadores aritméticos e parênteses. A DSL não executa código:
nome, tamanho, sintaxe e divisão por zero são validados antes da exibição.
Fórmulas acompanham CSV, impressão e definições salvas.

Datas inválidas, períodos invertidos e IDs que não sejam UUIDs são recusados
pelo servidor. Consultas de dimensão usam junções internas com autoridades
normalizadas e a consulta continua protegida pela permissão efetiva
`pode_biblioteca`. A validade dos filtros é confirmada em teste automatizado e
no Supabase Docker local; nenhuma alteração remota é aplicada.

O total de associações ativas considera também a data de início e a data final
inclusiva. Registros com status ativo, mas ainda futuros ou vencidos, não entram
no indicador de vigentes.
