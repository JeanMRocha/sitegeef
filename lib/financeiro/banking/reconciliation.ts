import { createHmac, timingSafeEqual } from 'node:crypto';
import type {
  LedgerMovementSummary,
  ReconciliationCandidate,
  ReconciliationSummary,
  StatementEntryRecord,
} from './types';

const MS_PER_DAY = 86_400_000;

export function centsToReais(cents: number): number {
  if (!Number.isFinite(cents)) {
    throw new Error('Valor em centavos inválido.');
  }
  return Number((cents / 100).toFixed(2));
}

export function reaisToCents(reais: number): number {
  if (!Number.isFinite(reais)) {
    throw new Error('Valor em reais inválido.');
  }
  return Math.round(reais * 100);
}

function isWithinOneDay(isoA: string, isoB: string): boolean {
  const dateA = new Date(isoA);
  const dateB = new Date(isoB);
  if (Number.isNaN(dateA.getTime()) || Number.isNaN(dateB.getTime())) return false;
  const dayA = Date.UTC(dateA.getUTCFullYear(), dateA.getUTCMonth(), dateA.getUTCDate());
  const dayB = Date.UTC(dateB.getUTCFullYear(), dateB.getUTCMonth(), dateB.getUTCDate());
  return Math.abs(dayA - dayB) <= MS_PER_DAY;
}

export function findReconciliationCandidates(
  entry: StatementEntryRecord,
  ledgerMovements: LedgerMovementSummary[],
  alreadyMatchedMovementIds: Set<string> = new Set(),
): ReconciliationCandidate[] {
  const expectedLedgerType = entry.tipo === 'credito' ? 'entrada' : 'saida';
  const entryCents = reaisToCents(entry.valor);
  const normalizedTxid = entry.txid?.trim().toLowerCase() ?? '';
  const normalizedE2E = entry.end_to_end_id?.trim().toLowerCase() ?? '';

  const exactMatches: ReconciliationCandidate[] = [];
  const heuristicMatches: ReconciliationCandidate[] = [];

  for (const movement of ledgerMovements) {
    if (alreadyMatchedMovementIds.has(movement.id)) continue;
    if (movement.tipo !== expectedLedgerType) continue;
    if (reaisToCents(movement.valor) !== entryCents) continue;

    const descriptionLower = movement.descricao.toLowerCase();
    const matchesReference =
      (normalizedTxid.length > 0 && descriptionLower.includes(normalizedTxid))
      || (normalizedE2E.length > 0 && descriptionLower.includes(normalizedE2E));

    if (matchesReference) {
      exactMatches.push({
        movimentoId: movement.id,
        reason: 'txid_ou_e2e_exato',
        confidence: 'alta',
        descricao: movement.descricao,
        data: movement.data,
        valor: movement.valor,
      });
      continue;
    }

    if (isWithinOneDay(entry.data_transacao, movement.data)) {
      heuristicMatches.push({
        movimentoId: movement.id,
        reason: 'valor_data_sentido',
        confidence: 'media',
        descricao: movement.descricao,
        data: movement.data,
        valor: movement.valor,
      });
    }
  }

  return [...exactMatches, ...heuristicMatches];
}

export function calculateReconciliationSummary(
  bankAvailableCents: number,
  ledgerBalanceReais: number,
  entries: Pick<StatementEntryRecord, 'status_conciliacao' | 'tipo' | 'valor'>[],
): ReconciliationSummary {
  const ledgerBalanceCents = reaisToCents(ledgerBalanceReais);
  let pendingEntriesCount = 0;
  let pendingCreditsCents = 0;
  let pendingDebitsCents = 0;

  for (const entry of entries) {
    if (entry.status_conciliacao !== 'pendente') continue;
    pendingEntriesCount += 1;
    const amountCents = reaisToCents(entry.valor);
    if (entry.tipo === 'credito') {
      pendingCreditsCents += amountCents;
    } else {
      pendingDebitsCents += amountCents;
    }
  }

  const differenceCents = bankAvailableCents - ledgerBalanceCents;
  return {
    bankAvailableCents,
    ledgerBalanceCents,
    differenceCents,
    pendingEntriesCount,
    pendingCreditsCents,
    pendingDebitsCents,
    isBalanced: differenceCents === 0 && pendingEntriesCount === 0,
  };
}

export function verifyStoneWebhookSignature(
  rawBody: string,
  signatureHeader: string | null | undefined,
  secret: string | null | undefined,
): boolean {
  if (!secret || !signatureHeader) return false;
  const cleanedSignature = signatureHeader.trim().replace(/^sha256=/i, '');
  if (!/^[a-f0-9]{64}$/i.test(cleanedSignature)) return false;

  const expectedHex = createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const receivedBuf = Buffer.from(cleanedSignature, 'hex');
  if (expectedBuf.length !== receivedBuf.length) return false;

  return timingSafeEqual(expectedBuf, receivedBuf);
}
