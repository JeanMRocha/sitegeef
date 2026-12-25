# Pedidos de aquisição da Biblioteca

O fluxo de aquisição agrupa títulos e quantidades por fornecedor, mantém os
estados do pedido e incorpora cada recebimento ao acervo. Pagamentos são
lançados à parte pelo perfil Financeiro e conciliados com o pedido.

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
   necessário selecionar uma antes de aprovar. A administração pode configurar
   faixas de valor em **Alçadas por valor**; cada faixa cria uma permissão RBAC
   independente que deve ser atribuída ao papel aprovador. O cálculo inclui os
   preços de todos os itens e o frete da proposta selecionada. Com faixas
   ativas, preços ausentes e valores acima do maior limite bloqueiam a
   aprovação. Sem faixas cadastradas, permanece o fluxo de aprovação atual.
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

- A página exige `pode_biblioteca_consultar`; o perfil legado `bibliotecario`
  mantém acesso pela compatibilidade RBAC.
- Escritas são feitas por funções transacionais com `auth.uid()` e verificação
  da permissão efetiva `pode_biblioteca_operar`; tabelas não concedem escrita
  direta.
- Solicitar, cancelar, cotar e receber exigem operação da Biblioteca. Aprovar
  exige ainda a permissão RBAC `pode_aprovar_aquisicoes_biblioteca`, atribuível
  a papéis personalizados. A interface oculta a aprovação para os demais e a
  RPC repete a checagem no banco.
- A tela permite consultar pedidos sem permissão de escrita. Formulários de
  criação, configuração, cotação, seleção, recebimento e cancelamento só são
  exibidos a quem possui `pode_biblioteca_operar`; a aprovação usa sua permissão
  dedicada e continua separada da operação comum.
- A aprovação, recebimentos e cancelamento ficam em eventos append-only.
- Faixas por valor só podem ser configuradas pela administração de usuários.
  Cada alteração mantém snapshot auditável e cria ou atualiza uma permissão
  RBAC no módulo Biblioteca; a atribuição ao papel é feita em
  **Usuários → Papéis e permissões**. Faixa desativada não autoriza novos
  pedidos, mas sua permissão e histórico são preservados.
- A RPC calcula a menor faixa ativa que cobre o total do pedido e exige também
  `pode_aprovar_aquisicoes_biblioteca`. O limite não é inferido nem preenchido
  automaticamente. Se não houver faixas ativas, a autorização geral existente
  continua valendo.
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

O fluxo registra aprovação operacional, cotação concorrente e alçadas
configuráveis. Quando o Financeiro define orçamento por período e centro de
custo, aprovar reserva o total da compra; pagamento transforma reserva em valor
realizado e cancelamento libera somente o saldo não pago. Sem orçamento
aplicável, o sistema não presume limite. A gestão financeira fica em
**Financeiro → Orçamentos Biblioteca** e a conciliação em **Financeiro →
Aquisições Biblioteca**.

## Relatório de aquisições

O relatório está disponível na tela de pedidos. Os filtros por data de criação,
situação e fornecedor são validados no servidor. O CSV neutraliza valores que
poderiam ser interpretados como fórmulas por planilhas. A estimativa inclui
preços unitários vezes quantidade e frete da proposta selecionada; pedidos com
qualquer preço ausente são exibidos sem total e não entram na soma. Pagamentos
efetivos são conciliados em **Financeiro → Aquisições Biblioteca** e aparecem
no razão como saída vinculada ao pedido.

O conjunto **Aquisições (resumo operacional)** em Relatórios da Biblioteca
agrupa pedidos por situação e apresenta pedidos, linhas, quantidades solicitadas
e recebidas. O filtro usa a data de criação. Tela, CSV, PDF, impressão e
definições salvas usam o mesmo resumo. Ele não inclui fornecedor, preço, valor,
orçamento ou dado pessoal. O Financeiro mantém a responsabilidade por limites,
contas, centros de custo, pagamentos e conciliação.

## QA local

`tests/sql/biblioteca-livraria-rls.sql` exercita configuração inválida,
bloqueio da aprovação abaixo do mínimo, aprovação no limite e negação de
alteração por Livraria. Também cobre o recebimento em duas partes, pagamentos
financeiros por parcelas, idempotência, limite aprovado e separação dos perfis.
`npm run db:local:test-acquisition-tiers` cobre configuração e auditoria das
faixas, permissões dinâmicas, cálculo com frete, teto sem cobertura e
compatibilidade sem política de faixas. O comando
`npm run db:local:test-acquisition-budget` cobre configuração protegida pelo Financeiro,
limite disponível, reserva, pagamento parcial, liberação por cancelamento e
ausência de compromisso sem orçamento aplicável. Os registros são revertidos
no fim.
