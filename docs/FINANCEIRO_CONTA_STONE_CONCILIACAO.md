# Integração Conta Stone, Conciliação Bancária e Pix Livraria

**Data:** 23/12/2026  
**Escopo:** Arquitetura desacoplada pronta para **Sandbox/Mock local** e **Stone OpenBank** (Conta PJ: saldo, extrato, conciliação e cobrança Pix para vendas da Livraria).

> [!IMPORTANT]
> Nenhuma credencial, certificado mTLS ou chave real da Stone foi incluída neste repositório. O ambiente local opera em modo `mock` por padrão. As migrations e testes foram validados somente no Docker local (`supabase_db_geef-biblioteca-local`).

---

## 1. Arquitetura desacoplada (`lib/financeiro/banking/`)

Seguindo **Dependency Inversion (SOLID)** e **Single Responsibility**:

- [`types.ts`](file:///c:/Projetos/site-geef/lib/financeiro/banking/types.ts): contratos `BankingProvider`, `BankingAccountBalance`, `BankingStatementEntry`, `PixChargeRequest`, `PixChargeResult`, `ReconciliationCandidate` e `ReconciliationSummary`.
- [`mock-stone-provider.ts`](file:///c:/Projetos/site-geef/lib/financeiro/banking/mock-stone-provider.ts): `MockStoneProvider` determinístico para uso local/sandbox (saldo disponível/bloqueado sintéticos, extrato de exemplo com crédito Pix e tarifa, e geração de Pix Copia e Cola sintético).
- [`stone-openbank-provider.ts`](file:///c:/Projetos/site-geef/lib/financeiro/banking/stone-openbank-provider.ts): `StoneOpenBankProvider` com cliente HTTPS/mTLS e **Fail Fast** explícito quando credenciais ou token OAuth2 não estão definidos.
- [`provider-factory.ts`](file:///c:/Projetos/site-geef/lib/financeiro/banking/provider-factory.ts): seleciona o provedor a partir de `STONE_PROVIDER_MODE` (`mock` por padrão; `stone_openbank` quando habilitado).
- [`reconciliation.ts`](file:///c:/Projetos/site-geef/lib/financeiro/banking/reconciliation.ts): funções puras para conversão centavos↔reais, sugestão de conciliação (priorizando `txid`/`end_to_end_id`, depois sentido/valor exato em janela de ±1 dia), resumo de divergência e validação HMAC-SHA256 (`crypto.timingSafeEqual`).

---

## 2. Variáveis de ambiente para ativar Stone OpenBank real

Quando o GEEF obtiver as credenciais oficiais no portal Stone OpenBank, configurar apenas no ambiente de execução (nunca em Git):

| Variável | Obrigatória em produção | Uso |
|---|---|---|
| `STONE_PROVIDER_MODE` | Sim | Definir como `stone_openbank` (padrão local: `mock`). |
| `STONE_OPENBANK_BASE_URL` | Sim | URL base HTTPS da API Stone OpenBank. |
| `STONE_OPENBANK_CLIENT_ID` | Sim | Identificador da aplicação cliente OAuth2. |
| `STONE_OPENBANK_ACCOUNT_ID` | Sim | Identificador da Conta PJ Stone do GEEF. |
| `STONE_OPENBANK_PRIVATE_KEY_PEM` | Sim | Chave privada PEM para autenticação mTLS. |
| `STONE_OPENBANK_CLIENT_CERT_PEM` | Conforme contrato mTLS | Certificado público PEM do cliente mTLS. |
| `STONE_OPENBANK_TOKEN_URL` | Opcional | Endpoint de emissão/renovação OAuth2 (para evolução futura de refresh automático). |
| `STONE_OPENBANK_ACCESS_TOKEN` | Temporário | Bearer token OAuth2 ativo enquanto o fluxo de emissão automática não for plugado. |
| `STONE_OPENBANK_WEBHOOK_SECRET` | Sim (webhook) | Segredo compartilhado para validar HMAC-SHA256 em `POST /api/webhooks/stone`. |

---

## 3. Banco de dados, RLS e RPCs (`supabase/migrations/20261225110000_financeiro_stone_conciliacao_pix.sql`)

### Tabelas criadas
- `public.financeiro_contas_bancarias`: snapshot do saldo disponível/bloqueado e data de sincronização. RLS restrito a `can_access_finance_module()`.
- `public.financeiro_extrato_bancario`: itens de extrato com idempotência por `(conta_bancaria_id, transacao_externa_id)` e vínculo único parcial `(movimento_financeiro_id)` para impedir conciliação duplicada. RLS restrito a `can_access_finance_module()`.
- `public.livraria_cobrancas_pix`: cobranças Pix geradas para vendas pendentes da Livraria, com `txid` único e unicidade parcial para uma cobrança `ativa` ou `paga` por venda. RLS de leitura para `can_access_library_module('livraria')` ou `can_access_finance_module()`.

### RPCs transacionais (`SECURITY DEFINER`)
- `finance_sync_bank_account_snapshot(...)`: atualiza saldo e importa itens de extrato idempotentemente (`ON CONFLICT DO NOTHING`).
- `finance_reconcile_statement_entry(p_extrato_id, p_movimento_financeiro_id)`: bloqueia linhas com `FOR UPDATE`, valida compatibilidade de sentido (`credito`↔`entrada`, `debito`↔`saida`) e valor exato, e concilia atomicamente.
- `finance_ignore_statement_entry(p_extrato_id)`: marca lançamento pendente (ex.: tarifa ainda não lançada) como `ignorado`.
- `store_create_pix_charge(...)`: exige módulo Livraria e grava cobrança Pix para venda pendente com valor positivo.
- `store_confirm_pix_payment(p_txid, p_end_to_end_id, p_valor_pago, p_transacao_externa_id)`: acessível por Livraria, Financeiro ou `service_role` (webhook validado por HMAC). Em uma única transação idempotente:
  1. marca a cobrança Pix como `paga`;
  2. quita a venda em `movimentos_livraria` como `pix`;
  3. registra entrada em `movimentos_financeiros` com chave única `('livraria', 'movimento_livraria', movimento_id)`;
  4. se o item correspondente já estiver em `financeiro_extrato_bancario` (por `txid`, `end_to_end_id` ou `transacao_externa_id`), concilia automaticamente.

---

## 4. Fluxos de UI e API

- **Financeiro (`/admin/financeiro/conciliacao`):**
  - Link direto em `/admin/financeiro` ("Conta Stone & Conciliação").
  - Cards com saldo Stone disponível/bloqueado, saldo do razão GEEF, diferença (Banco − Razão) e itens pendentes.
  - Botão de sincronização, sugestões de conciliação e ações **Conciliar** / **Ignorar**.
- **Livraria (`/admin/livraria/vendas-pendentes`):**
  - Mantém o recebimento manual existente.
  - Adiciona **Gerar Pix Stone** (exibindo `txid` e código Copia e Cola).
  - Em modo `mock`, exibe **Confirmar Pix (sandbox)** para testar o fluxo integral até o razão e conciliação.
- **Webhook (`POST /api/webhooks/stone`):**
  - Retorna `503` se `STONE_OPENBANK_WEBHOOK_SECRET` não estiver configurado.
  - Retorna `401` se a assinatura HMAC (`x-stone-signature` / `x-webhook-signature`) for inválida.
  - Chama `store_confirm_pix_payment` via `createServiceRoleClient()`.

---

## 5. Validações executadas

- `npm run db:local:test-stone-conciliacao` (`tests/sql/financeiro-stone-conciliacao.sql`): idempotência de sincronização, criação/liquidação atômica e idempotente de Pix, conciliação automática do extrato e bloqueios RLS/RBAC para Livraria, Biblioteca e `anon`.
- `npm test`: `tests/financeiro-stone-banking.test.ts` + suíte completa (**87 arquivos, 865 testes**).
- `npm run type-check`: `tsc --noEmit`.
