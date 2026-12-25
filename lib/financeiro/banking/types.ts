export type BankingProviderName = 'stone';
export type BankingProviderMode = 'mock' | 'stone_openbank';
export type BankingStatementDirection = 'credito' | 'debito';

export interface BankingAccountBalance {
  accountId: string;
  availableCents: number;
  blockedCents: number;
  totalCents: number;
  currency: 'BRL';
  syncedAt: string;
  provider: BankingProviderName;
  mode: BankingProviderMode;
}

export interface BankingStatementEntry {
  externalId: string;
  endToEndId?: string | null;
  txid?: string | null;
  direction: BankingStatementDirection;
  amountCents: number;
  occurredAt: string;
  description: string;
  counterpartyName?: string | null;
  paymentMethod?: string | null;
}

export interface PixChargeRequest {
  movementId: string;
  amountCents: number;
  description: string;
  expiresInSeconds?: number;
}

export interface PixChargeResult {
  txid: string;
  copyPasteCode: string;
  expiresAt: string;
  status: 'ativa';
  provider: BankingProviderName;
  mode: BankingProviderMode;
}

export interface LedgerMovementSummary {
  id: string;
  tipo: 'entrada' | 'saida';
  valor: number;
  data: string;
  descricao: string;
  origem_modulo?: string | null;
  origem_tipo?: string | null;
  origem_id?: string | null;
}

export interface StatementEntryRecord {
  id: string;
  transacao_externa_id: string;
  end_to_end_id?: string | null;
  txid?: string | null;
  tipo: BankingStatementDirection;
  valor: number;
  data_transacao: string;
  descricao: string;
  status_conciliacao: 'pendente' | 'conciliado' | 'ignorado';
  movimento_financeiro_id?: string | null;
}

export interface ReconciliationCandidate {
  movimentoId: string;
  reason: 'txid_ou_e2e_exato' | 'valor_data_sentido';
  confidence: 'alta' | 'media';
  descricao: string;
  data: string;
  valor: number;
}

export interface ReconciliationSummary {
  bankAvailableCents: number;
  ledgerBalanceCents: number;
  differenceCents: number;
  pendingEntriesCount: number;
  pendingCreditsCents: number;
  pendingDebitsCents: number;
  isBalanced: boolean;
}

export interface BankingProvider {
  getMode(): BankingProviderMode;
  isConfigured(): boolean;
  getBalance(): Promise<BankingAccountBalance>;
  listStatement(fromIso: string, toIso: string): Promise<BankingStatementEntry[]>;
  createPixCharge(request: PixChargeRequest): Promise<PixChargeResult>;
}
