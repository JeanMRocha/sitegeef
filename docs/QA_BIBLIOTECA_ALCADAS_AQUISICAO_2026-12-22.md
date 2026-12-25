# QA local — alçadas de aquisição da Biblioteca

Data: 22/12/2026
Escopo: banco Docker local `.local-geef`; nenhuma migração remota foi aplicada.

## Regras entregues

- Administradores configuram faixas de valor e desativam faixas com histórico de auditoria.
- Cada faixa ativa exige a permissão geral de aprovação e a permissão RBAC específica da faixa.
- O valor considera preços de todos os itens e o frete da cotação selecionada.
- Pedidos acima de todas as faixas não podem ser aprovados. Sem faixas ativas, continua valendo a regra anterior de aprovação.
- A configuração não presume limites institucionais; a administração define as faixas aplicáveis.

## Evidências

- `npm run type-check` — aprovado.
- `npm run db:local:test-acquisition-tiers` — aprovado; configuração, proteção contra escrita/leitura indevida, auditoria, permissão por faixa, frete, teto sem cobertura e compatibilidade sem faixas.
- `npm run db:local:test-rls` — aprovado; suíte RLS/RBAC integrada, incluindo múltiplos assuntos e inventário.
- `npm run db:local:test-interbibliotecas` — aprovado; custódia e devolução de cópia parceira.
- A home pública em `http://localhost:3500/` foi aberta em Chromium limpo: CSS carregado, 1.558 regras disponíveis, cabeçalho `display: flex`, hero `display: grid`, tipografia Manrope e nenhuma falha de rede. Para abas antigas, atualizar com `Ctrl+Shift+R`.

## Correção relacionada encontrada no QA

A migração de cópias interbibliotecas redefinia a consulta do inventário com filtro apenas pelo assunto principal e removia o suporte a assuntos secundários. A migração `20261224270000_biblioteca_inventario_excluir_copias_parceiras.sql` restaura o helper de múltiplos assuntos e mantém a exclusão das cópias temporárias de parceiros.

## Aplicação

As duas migrações deste estágio foram aplicadas e validadas somente no banco local. O manifesto mantém o estado remoto como pendente; promover para produção exige o fluxo normal de revisão e aplicação.
