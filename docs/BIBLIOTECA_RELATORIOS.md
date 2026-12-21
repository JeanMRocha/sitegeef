# Relatórios da Biblioteca

## Filtros do relatório

Em **Administração → Biblioteca → Relatórios**, escolha a data inicial e final
para limitar os empréstimos em aberto e atrasados pela data de retirada. O
filtro é inclusivo nas duas pontas. **Localização** limita exemplares e listas
de circulação; **assunto/categoria** limita obras, exemplares e circulação.
Localização e assunto podem ser combinados. Sem seleção, são usados todos os
registros disponíveis.

Os cartões de **acervo e circulação** respeitam assunto e localização; o
período restringe somente os empréstimos. Reservas, associações ativas e multas
pendentes aparecem em um bloco separado de **indicadores gerais atuais**, sem
filtros dimensionais. O CSV usa o mesmo conjunto de filtros para os cartões de
acervo e as linhas detalhadas de empréstimos; os indicadores gerais continuam
identificados como totais sem filtro. Campos textuais são escapados e fórmulas
de planilha são neutralizadas.

## Impressão e PDF

Use **Versão para impressão** para abrir uma página consolidada com os filtros
ativos, horário de geração, indicadores e todas as linhas de empréstimos em
aberto encontradas pelos filtros. A impressão usa o CSS de impressão do GEEF,
remove controles de tela e ajusta tabelas e cartões para papel. No diálogo do
navegador, escolha a impressora ou **Salvar como PDF**. O CSV continua
disponível para processamento dos dados.

## Definições salvas

Em **Relatórios salvos**, salve os filtros aplicados com um nome e reutilize-os
depois pelo botão **Executar**. Cada definição é privada para o bibliotecário
que a criou. A camada do banco também exige acesso à Biblioteca e valida os
campos permitidos; a definição não altera dados nem cria métricas novas.
Filtros salvos incluem período, localização e assunto/categoria.

Datas inválidas, períodos invertidos e IDs que não sejam UUIDs são recusados
pelo servidor. Consultas de dimensão usam junções internas com autoridades
normalizadas e a consulta continua protegida pela permissão efetiva
`pode_biblioteca`. A validade dos filtros é confirmada em teste automatizado e
no Supabase Docker local; nenhuma alteração remota é aplicada. O arquivo PDF
depende do mecanismo de impressão do navegador e não é gravado pelo servidor.

O total de associações ativas considera também a data de início e a data final
inclusiva. Registros com status ativo, mas ainda futuros ou vencidos, não entram
no indicador de vigentes.
