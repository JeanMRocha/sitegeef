# Handoff de continuação — módulo Biblioteca GEEF

## Estado do objetivo

O objetivo de concluir a implementação adaptada do módulo Biblioteca está
pausado a pedido do usuário. Retomar este documento antes de iniciar novas
alterações. Manter commits pequenos por etapa e preservar mudanças não
relacionadas.

## Última etapa concluída (23/12/2026)

- **Recuperação de integridade do Docker local:** detectado que o banco
  anterior estava sem RLS/policies/triggers/FKs/índices parciais (`0/150` RLS).
  Reconstruído com `db:local:prepare && db:local:reset && db:local:import`,
  restaurando 114 tabelas com RLS, 204 policies, 46 triggers, 253 FKs e
  `movimentos_financeiros_origem_uidx`. Novo backup íntegro em
  `.local-geef/backups/geef-local-20261223T235117Z.dump` (1.506.666 bytes).
- **Checkpoint dos subledgers Financeiro, Biblioteca e Livraria concluído**
  (`6cd1937`): `npm run db:local:test-financeiro-subledgers` passou cobrindo
  atomicidade, idempotência, conciliação exata e bloqueios RBAC/RLS. Evidência
  em `docs/QA_SUBLEDGERS_FINANCEIRO_2026-12-23.md`.
- **Base da integração Conta Stone, Conciliação e Pix Livraria implementada**
  (modo Sandbox/Mock local ativo por padrão, pronto para `stone_openbank` via
  variáveis de ambiente):
  - Camada desacoplada em `lib/financeiro/banking/`.
  - Migration `supabase/migrations/20261225110000_financeiro_stone_conciliacao_pix.sql`
    (187 migrations no mapa local) aplicada somente no Docker local.
  - Telas `/admin/financeiro/conciliacao`, Pix integrado em
    `/admin/livraria/vendas-pendentes` e webhook HMAC em
    `app/api/webhooks/stone/route.ts`.
  - Documentação em `docs/FINANCEIRO_CONTA_STONE_CONCILIACAO.md`.

## Próximo checkpoint recomendado

1. Definir com o Financeiro os valores oficiais de contas contábeis e centros de
   custo em `/admin/financeiro/configuracoes/biblioteca` e
   `/admin/financeiro/configuracoes/livraria`, além da taxa/teto de multa em
   `/admin/biblioteca/regras`.
2. Quando o GEEF receber as credenciais oficiais da Stone OpenBank (mTLS +
   OAuth2 + webhook secret), configurar as variáveis listadas em
   `docs/FINANCEIRO_CONTA_STONE_CONCILIACAO.md` e implementar o fluxo de
   emissão/renovação automática do Bearer token OAuth2 caso o contrato exija.
3. Manter como gates a revisão LGPD de Patrimônio e qualquer implantação remota
   (somente com MCP isolado `supabase-geef` autenticado e autorização
   operacional).

## Preparação ao retomar

No checkout `C:\Projetos\site-geef`, seguir o `AGENTS.md`: iniciar e verificar
Autoreflex, buscar as skills relevantes, conferir Git e banco local e ler este
handoff. Não executar reset/import antes de validar o backup local disponível.
