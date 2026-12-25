'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { requireModuleAccess } from '@/lib/auth/permissions';
import { getBankingProvider } from '@/lib/financeiro/banking/provider-factory';
import {
  calculateReconciliationSummary,
  centsToReais,
  findReconciliationCandidates,
  reaisToCents,
} from '@/lib/financeiro/banking/reconciliation';
import type {
  BankingProviderMode,
  LedgerMovementSummary,
  ReconciliationCandidate,
  ReconciliationSummary,
  StatementEntryRecord,
} from '@/lib/financeiro/banking/types';

export interface BankAccountSnapshot {
  id: string;
  provedor: string;
  apelido: string;
  conta_externa_id: string;
  ambiente: BankingProviderMode;
  ativo: boolean;
  ultimo_saldo_disponivel: number | null;
  ultimo_saldo_bloqueado: number | null;
  ultimo_saldo_sincronizado_em: string | null;
}

export interface StatementRowWithCandidates extends StatementEntryRecord {
  candidates: ReconciliationCandidate[];
  contraparte_nome?: string | null;
}

export interface ConciliacaoDashboardData {
  mode: BankingProviderMode;
  providerConfigured: boolean;
  account: BankAccountSnapshot | null;
  entries: StatementRowWithCandidates[];
  unmatchedLedger: LedgerMovementSummary[];
  summary: ReconciliationSummary;
  ledgerBalanceReais: number;
}

export async function getConciliacaoDashboard(): Promise<ConciliacaoDashboardData> {
  await requireModuleAccess('pode_financeiro', ['financeiro']);
  const provider = getBankingProvider();
  const supabase = await createClient();

  const [accountRes, entriesRes, ledgerRes] = await Promise.all([
    supabase
      .from('financeiro_contas_bancarias')
      .select('id, provedor, apelido, conta_externa_id, ambiente, ativo, ultimo_saldo_disponivel, ultimo_saldo_bloqueado, ultimo_saldo_sincronizado_em')
      .eq('provedor', 'stone')
      .order('atualizado_em', { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from('financeiro_extrato_bancario')
      .select('id, transacao_externa_id, end_to_end_id, txid, tipo, valor, data_transacao, descricao, contraparte_nome, status_conciliacao, movimento_financeiro_id')
      .order('data_transacao', { ascending: false })
      .limit(100),
    supabase
      .from('movimentos_financeiros')
      .select('id, tipo, valor, data, descricao, origem_modulo, origem_tipo, origem_id')
      .order('data', { ascending: false })
      .limit(250),
  ]);

  const account = (accountRes.data ?? null) as BankAccountSnapshot | null;
  const rawEntries = (entriesRes.data ?? []) as Array<StatementEntryRecord & { contraparte_nome?: string | null }>;
  const ledgerRows = (ledgerRes.data ?? []) as LedgerMovementSummary[];

  const matchedIds = new Set<string>(
    rawEntries
      .map((item) => item.movimento_financeiro_id)
      .filter((value): value is string => Boolean(value)),
  );

  const ledgerBalanceReais = ledgerRows.reduce((acc, row) => {
    const amount = Number(row.valor ?? 0);
    return row.tipo === 'entrada' ? acc + amount : acc - amount;
  }, 0);

  const entries: StatementRowWithCandidates[] = rawEntries.map((entry) => ({
    ...entry,
    valor: Number(entry.valor),
    candidates:
      entry.status_conciliacao === 'pendente'
        ? findReconciliationCandidates(
            { ...entry, valor: Number(entry.valor) },
            ledgerRows.map((row) => ({ ...row, valor: Number(row.valor) })),
            matchedIds,
          )
        : [],
  }));

  const bankAvailableCents = account?.ultimo_saldo_disponivel == null
    ? 0
    : reaisToCents(Number(account.ultimo_saldo_disponivel));

  const summary = calculateReconciliationSummary(bankAvailableCents, ledgerBalanceReais, entries);
  const unmatchedLedger = ledgerRows
    .filter((row) => !matchedIds.has(row.id))
    .map((row) => ({ ...row, valor: Number(row.valor) }));

  return {
    mode: provider.getMode(),
    providerConfigured: provider.isConfigured(),
    account,
    entries,
    unmatchedLedger,
    summary,
    ledgerBalanceReais: Number(ledgerBalanceReais.toFixed(2)),
  };
}

export async function sincronizarContaStone() {
  await requireModuleAccess('pode_financeiro', ['financeiro']);
  const provider = getBankingProvider();

  if (!provider.isConfigured()) {
    return {
      success: false,
      message: 'Stone OpenBank ainda não possui todas as credenciais configuradas no ambiente.',
    };
  }

  try {
    const now = new Date();
    const from = new Date(now.getTime() - 30 * 86_400_000);
    const [balance, entries] = await Promise.all([
      provider.getBalance(),
      provider.listStatement(from.toISOString(), now.toISOString()),
    ]);

    const supabase = await createClient();
    const { data, error } = await supabase.rpc('finance_sync_bank_account_snapshot', {
      p_provedor: balance.provider,
      p_apelido: balance.mode === 'mock' ? 'Conta Stone (Sandbox)' : 'Conta Stone GEEF',
      p_conta_externa_id: balance.accountId,
      p_ambiente: balance.mode,
      p_saldo_disponivel: centsToReais(balance.availableCents),
      p_saldo_bloqueado: centsToReais(balance.blockedCents),
      p_sincronizado_em: balance.syncedAt,
      p_itens: entries.map((entry) => ({
        transacao_externa_id: entry.externalId,
        end_to_end_id: entry.endToEndId ?? null,
        txid: entry.txid ?? null,
        tipo: entry.direction,
        valor: centsToReais(entry.amountCents),
        data_transacao: entry.occurredAt,
        descricao: entry.description,
        contraparte_nome: entry.counterpartyName ?? null,
      })),
    });

    if (error) {
      return { success: false, message: 'Não foi possível persistir o snapshot da conta Stone.' };
    }

    const result = (data ?? {}) as { inseridos?: number; ignorados?: number };
    revalidatePath('/admin/financeiro/conciliacao');
    revalidatePath('/admin/financeiro');
    return {
      success: true,
      message: `Sincronização concluída: ${result.inseridos ?? 0} novo(s) lançamento(s), ${result.ignorados ?? 0} já existente(s).`,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Falha ao consultar a API Stone.';
    return { success: false, message };
  }
}

export async function conciliarItemExtrato(extratoId: string, movimentoFinanceiroId: string) {
  await requireModuleAccess('pode_financeiro', ['financeiro']);
  if (!extratoId || !movimentoFinanceiroId) {
    return { success: false, message: 'Selecione o item do extrato e o lançamento correspondente.' };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('finance_reconcile_statement_entry', {
    p_extrato_id: extratoId,
    p_movimento_financeiro_id: movimentoFinanceiroId,
  });

  if (error || data !== true) {
    return {
      success: false,
      message: error?.message || 'Não foi possível conciliar o item do extrato.',
    };
  }

  revalidatePath('/admin/financeiro/conciliacao');
  revalidatePath('/admin/financeiro');
  return { success: true, message: 'Item conciliado com sucesso.' };
}

export async function ignorarItemExtrato(extratoId: string) {
  await requireModuleAccess('pode_financeiro', ['financeiro']);
  if (!extratoId) {
    return { success: false, message: 'Item do extrato inválido.' };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('finance_ignore_statement_entry', {
    p_extrato_id: extratoId,
  });

  if (error || data !== true) {
    return {
      success: false,
      message: error?.message || 'Não foi possível ignorar o item do extrato.',
    };
  }

  revalidatePath('/admin/financeiro/conciliacao');
  return { success: true, message: 'Item marcado como ignorado.' };
}
