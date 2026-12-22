# Pedidos de aquisição da Biblioteca

O fluxo de aquisição agrupa títulos e quantidades por fornecedor, mantém os
estados do pedido e incorpora cada recebimento ao acervo. O registro de preço
fica no item e no exemplar; ele não cria lançamento no razão Financeiro.

## Operação

1. Em **Biblioteca → Pedidos de aquisição**, crie um rascunho com fornecedor
   ativo e observação opcional.
2. Adicione cada obra e quantidade. O mesmo pedido aceita vários títulos e
   mantém um preço unitário opcional por título.
3. Antes da aprovação, registre as propostas completas recebidas: escolha o
   fornecedor, informe validade opcional, frete total e preço unitário para cada
   título. Compare o total estimado (itens e frete). A cotação escolhida atualiza fornecedor e preços do
   pedido; as demais ficam preservadas para auditoria. Propostas vencidas não
   podem ser escolhidas.
4. Envie o pedido para aprovação. O estado passa de `rascunho` para
   `solicitado`; a ação de aprovação registra operador e data. A regra em
   **Pedidos de aquisição → Regra de cotações** pode exigir de 0 a 100
   fornecedores distintos com proposta completa e válida. O padrão é 0, que
   não impõe quantidade mínima; se houver propostas registradas, ainda é
   necessário selecionar uma antes de aprovar.
5. Após aprovação, registre cada entrega, inclusive em partes. Cada unidade
   recebida gera um exemplar disponível com código único, fornecedor, número do
   pedido, datas e preço unitário. O estado fica `parcial` até todos os itens
   serem recebidos e então passa a `recebido`.
6. Pedidos antes do recebimento total podem ser cancelados com motivo. O que já
   foi recebido permanece no acervo e no histórico.
7. Use **Relatório de aquisições** para filtrar pedidos por data de criação,
   situação e fornecedor. O resumo mostra quantidades solicitadas/recebidas e
   soma estimativas somente para pedidos com preço registrado em todos os
   itens; o resultado pode ser exportado em CSV.

## Segurança e integridade

- A página exige a permissão da Biblioteca e o perfil `bibliotecario`.
- Escritas são feitas por funções transacionais com `auth.uid()` e verificação
  da permissão efetiva `pode_biblioteca`; tabelas não concedem escrita direta.
- A aprovação, recebimentos e cancelamento ficam em eventos append-only.
- Cotações completas são imutáveis; a seleção fica limitada aos estados
  `rascunho` e `solicitado`, grava auditoria e atualiza fornecedor/preços
  atomicamente. A regra de quantidade mínima é validada novamente no banco no
  momento da aprovação e conta apenas fornecedores distintos, com proposta
  completa e dentro da validade. O controle administrativo só aceita inteiros
  entre 0 e 100 e atualiza operador/data da configuração.
- As funções bloqueiam pedido/item durante transições e recebimentos, impedem
  receber acima do saldo e mantêm o histórico quando um pedido é cancelado.
- Livraria pode manter seu acesso compartilhado ao catálogo, mas não lê nem
  altera os pedidos internos da Biblioteca.

## Limite funcional atual

O fluxo registra aprovação operacional e cotação concorrente, mas não define
limite financeiro, alçada por valor, empenho, pagamento ou integração com o
Financeiro. Esses controles dependem de decisão institucional; o valor da
aquisição não é tratado como movimento financeiro.

## Relatório de aquisições

O relatório está disponível na tela de pedidos. Os filtros por data de criação,
situação e fornecedor são validados no servidor. O CSV neutraliza valores que
poderiam ser interpretados como fórmulas por planilhas. A estimativa inclui
preços unitários vezes quantidade e frete da proposta selecionada; pedidos com
qualquer preço ausente são exibidos sem total e não entram na soma. Nenhum dado
do relatório cria ou altera lançamentos financeiros.

## QA local

`tests/sql/biblioteca-livraria-rls.sql` exercita configuração inválida,
bloqueio da aprovação abaixo do mínimo, aprovação no limite e negação de
alteração por Livraria. Também cobre o recebimento em duas partes e negação de
leitura dos dados internos. Os registros são revertidos no fim.
