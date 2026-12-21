# Relatórios da Biblioteca

## Período da circulação

Em **Administração → Biblioteca → Relatórios**, escolha a data inicial e final
para limitar os empréstimos em aberto e atrasados pela data de retirada. O
filtro é inclusivo nas duas pontas. Sem datas, o relatório mostra a situação
corrente completa.

Os cartões de obras, exemplares, reservas, associações e multas continuam
representando o estado atual do módulo. O filtro temporal não altera esses
totais. O CSV usa o mesmo intervalo e inclui obra, código do exemplar, retirada,
leitor, prazo e situação, com proteção contra fórmulas de planilha.

Datas inválidas e períodos invertidos são recusados pelo servidor. A consulta
continua protegida pela permissão efetiva `pode_biblioteca`.
