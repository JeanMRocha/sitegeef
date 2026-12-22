# Financeiro de aquisições da Biblioteca

## Escopo

O Financeiro registra pagamentos dos pedidos de aquisição aprovados pela
Biblioteca. A autorização de compra e a liquidação financeira pertencem a
escopos diferentes: bibliotecários mantêm pedidos/cotações; operadores do
Financeiro classificam e pagam. Cada parcela cria um movimento de saída no
razão com origem `biblioteca` e categoria `aquisicao_biblioteca`.

## Configuração

1. Abra **Financeiro → Integração Biblioteca**.
2. Em **Pagamentos de aquisições**, escolha uma conta de despesa ativa e, se
   aplicável, um centro de custo.
3. Salve a classificação. Mudanças posteriores atualizam os lançamentos já
   vinculados à origem `pagamento_aquisicao_biblioteca`.

## Pagamento

1. Abra **Financeiro → Aquisições Biblioteca**.
2. Escolha um pedido aprovado com todos os itens precificados.
3. Informe o valor da parcela, data, forma de pagamento e a referência de
   fatura ou comprovante, quando disponível.
4. Repita para parcelas seguintes; o sistema calcula o saldo aprovado e impede
   pagamentos acima dele.

O total aprovado considera o preço unitário vezes a quantidade solicitada e o
frete da cotação selecionada. Pedidos aprovados sem uma cotação selecionada
podem ser pagos quando todos os itens têm preço registrado. O sistema não
admite pagamento de pedido cancelado nem de pedidos sem valor determinado.

## Segurança e conciliação

- A página, a consulta e a gravação exigem `pode_financeiro`; acesso da
  Biblioteca à operação de compras não concede acesso a pagamentos nem ao
  razão.
- A RPC financeira bloqueia o pedido durante a validação do saldo, aceita
  chave de idempotência e grava a parcela e o movimento do razão na mesma
  transação.
- Um lançamento manual não pode preencher campos de origem. A policy do razão
  reserva esses campos para as RPCs transacionais de integração, e o teste SQL
  tenta forjar uma origem da Biblioteca com perfil Financeiro antes de validar
  uma venda real da Livraria e pagamentos reais da Biblioteca.
- O razão identifica operações manuais, Biblioteca e Livraria e oferece filtros
  por origem; Eventos e Tarefeiros já têm espaço no filtro para suas futuras
  integrações. Movimentos integrados são somente leitura no Financeiro e as
  alterações devem ocorrer no módulo que os criou.
- O smoke autenticado cria uma venda sintética com a RPC da Livraria, confere o
  rótulo, filtro e detalhe somente leitura e remove todos os registros de QA no
  encerramento.
- O movimento tem origem única por parcela. Pagamentos parciais permanecem
  vinculados ao pedido e são exibidos na tela financeira.
- A conta de despesa do razão limita o valor de cada movimento ao limite da
  coluna financeira existente (`R$ 99.999.999,99`).
- As faixas de aprovação são configuradas no módulo Biblioteca pela
  administração de usuários. O Financeiro não concede, altera nem contorna
  permissões de alçada; o pagamento só liquida um pedido que já foi aprovado.
- O empenho orçamentário continua pendente de política institucional e não é
  presumido pelo fluxo de pagamento.

## QA

`tests/sql/biblioteca-livraria-rls.sql` cobre autorização financeira, negação
para o perfil Biblioteca, conciliação de parcelas, idempotência e bloqueio de
pagamento acima do aprovado. O teste executa dentro de uma transação e reverte
os dados sintéticos.
