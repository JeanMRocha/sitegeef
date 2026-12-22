# QA local — orçamento das aquisições da Biblioteca

Data: 22/12/2026
Escopo: configuração e integração executadas somente em `.local-geef`, no Docker local.

## Regra funcional

- O Financeiro cria orçamento com nome, período, limite e centro de custo, sem valores padrão.
- Um orçamento ativo é aplicável quando o período inclui a data da aprovação e seu centro coincide com o centro configurado para a despesa das aquisições.
- A RPC da Biblioteca reserva atomicamente o valor de todos os itens mais o frete. Aprovação com preço incompleto ou saldo insuficiente é recusada.
- O pagamento mantém o limite utilizado constante, movendo o valor pago de reserva para realizado.
- Cancelamento libera somente o valor não pago. O realizado permanece consumindo o limite.
- Eventos append-only registram criação/alteração/desativação do orçamento e reserva/pagamento/liberação de cada compromisso.
- A consulta financeira entrega o histórico de forma agregada; a tela lista os eventos e links de pedido sem expor linhas de auditoria a outros módulos.
- Períodos ativos sobrepostos no mesmo centro são recusados. Período e centro não podem mudar depois de haver compromisso, e o limite não pode ser reduzido abaixo do uso.
- Sem orçamento ativo aplicável, nenhuma restrição de saldo é presumida.
- A UI, as RPCs, o RLS e os triggers limitam leitura/gestão ao Financeiro; a Biblioteca não ganha acesso a dados orçamentários.

## Evidências

- `npm run type-check` — aprovado.
- `npm run db:local:test-acquisition-budget` — aprovado; autorização, RLS, reserva, excesso de limite, pagamento parcial, cancelamento, concorrência de períodos, auditoria e ausência de política ativa.
- `npm run db:local:test-acquisition-budget-concurrency` — aprovado com duas sessões PostgreSQL: uma aprovação reservou R$ 7 de um teto de R$ 10; a segunda aguardou o lock e foi recusada.
- `npm run db:local:test-acquisition-tiers` — aprovado.
- `npm run db:local:test-rls` — aprovado; regressão da matriz geral não observada.
- `npm run qa:local:library-module` — aprovado com 46 grupos de verificação, incluindo criação, edição, exibição de eventos de auditoria e desativação do orçamento na tela Financeiro, sessão autenticada e sem exceções do navegador.
- A fixture do browser remove o orçamento e eventos após o smoke. A suíte SQL usa transação com rollback.

## Correção adicional

A tabela de eventos de pedidos aceitava `cotacao_registrada` e `cotacao_selecionada`, mas não aceitava o evento `cancelar` gravado pela RPC. As migrações `20261224290000_biblioteca_evento_cancelamento_aquisicao.sql` e `20261224300000_biblioteca_eventos_cotacao_cancelamento.sql` preservam os eventos de cotação e incluem cancelamento na constraint.

## Limite da evidência

As migrações `20261224280000_financeiro_orcamento_aquisicoes.sql`, `20261224290000_biblioteca_evento_cancelamento_aquisicao.sql`, `20261224300000_biblioteca_eventos_cotacao_cancelamento.sql`, `20261224310000_financeiro_auditar_compromissos_orcamentarios.sql` e `20261224320000_financeiro_consultar_historico_orcamento.sql` foram aplicadas e testadas no banco Docker local. Nenhuma migração foi aplicada ao Supabase remoto.
