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
   `solicitado`; a ação de aprovação registra operador e data.
5. Após aprovação, registre cada entrega, inclusive em partes. Cada unidade
   recebida gera um exemplar disponível com código único, fornecedor, número do
   pedido, datas e preço unitário. O estado fica `parcial` até todos os itens
   serem recebidos e então passa a `recebido`.
6. Pedidos antes do recebimento total podem ser cancelados com motivo. O que já
   foi recebido permanece no acervo e no histórico.

## Segurança e integridade

- A página exige a permissão da Biblioteca e o perfil `bibliotecario`.
- Escritas são feitas por funções transacionais com `auth.uid()` e verificação
  da permissão efetiva `pode_biblioteca`; tabelas não concedem escrita direta.
- A aprovação, recebimentos e cancelamento ficam em eventos append-only.
- Cotações completas são imutáveis; a seleção fica limitada aos estados
  `rascunho` e `solicitado`, grava auditoria e atualiza fornecedor/preços
  atomicamente. Se houver cotações, a aprovação exige uma proposta selecionada.
  Não existe regra automática de quantidade mínima de propostas.
- As funções bloqueiam pedido/item durante transições e recebimentos, impedem
  receber acima do saldo e mantêm o histórico quando um pedido é cancelado.
- Livraria pode manter seu acesso compartilhado ao catálogo, mas não lê nem
  altera os pedidos internos da Biblioteca.

## Limite funcional atual

O fluxo registra aprovação operacional e cotação concorrente, mas não define
limite financeiro, alçada por valor, empenho, pagamento ou integração com o
Financeiro. Esses controles dependem de decisão institucional; o valor da
aquisição não é tratado como movimento financeiro.

## QA local

`tests/sql/biblioteca-livraria-rls.sql` exercita o perfil Biblioteca criando,
solicitando, aprovando e recebendo um pedido em duas partes. O mesmo teste
confirma a negação de leitura à Livraria. Os registros são revertidos no fim.
