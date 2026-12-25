import { createHash } from 'node:crypto';
import type {
  BankingAccountBalance,
  BankingProvider,
  BankingStatementEntry,
  PixChargeRequest,
  PixChargeResult,
} from './types';

const MOCK_ACCOUNT_ID = 'stone-sandbox-geef-0001';
const DEFAULT_PIX_EXPIRATION_SECONDS = 3600;

function formatEmvField(id: string, value: string): string {
  return `${id}${String(value.length).padStart(2, '0')}${value}`;
}

function buildMockPixCopyPaste(txid: string, amountCents: number): string {
  const amount = (amountCents / 100).toFixed(2);
  const merchantAccount = formatEmvField('00', 'br.gov.bcb.pix') + formatEmvField('01', 'sandbox@stone.local');
  const additionalData = formatEmvField('05', txid.slice(0, 25));

  return [
    formatEmvField('00', '01'),
    formatEmvField('26', merchantAccount),
    formatEmvField('52', '0000'),
    formatEmvField('53', '986'),
    formatEmvField('54', amount),
    formatEmvField('58', 'BR'),
    formatEmvField('59', 'GEEF SANDBOX LIVRARIA'),
    formatEmvField('60', 'SAO PAULO'),
    formatEmvField('62', additionalData),
    '6304MOCK',
  ].join('');
}

function buildDeterministicTxid(movementId: string): string {
  const digest = createHash('sha256').update(`geef-stone-pix:${movementId}`).digest('hex');
  return `GEEF${digest.slice(0, 28).toUpperCase()}`;
}

export class MockStoneProvider implements BankingProvider {
  getMode() {
    return 'mock' as const;
  }

  isConfigured(): boolean {
    return true;
  }

  async getBalance(): Promise<BankingAccountBalance> {
    const availableCents = 154_280;
    const blockedCents = 5_000;
    return {
      accountId: MOCK_ACCOUNT_ID,
      availableCents,
      blockedCents,
      totalCents: availableCents + blockedCents,
      currency: 'BRL',
      syncedAt: new Date().toISOString(),
      provider: 'stone',
      mode: 'mock',
    };
  }

  async listStatement(fromIso: string, toIso: string): Promise<BankingStatementEntry[]> {
    const referenceDate = new Date(toIso || Date.now());
    const fromDate = new Date(fromIso || referenceDate.getTime() - 7 * 86_400_000);
    const entryBase = Number.isNaN(referenceDate.getTime()) ? new Date() : referenceDate;
    const dayKey = entryBase.toISOString().slice(0, 10);

    const sample: BankingStatementEntry[] = [
      {
        externalId: `MOCK-ST-${dayKey}-PIX-001`,
        endToEndId: `E16501555${dayKey.replaceAll('-', '')}0001MOCK`,
        txid: `GEEFMOCKPIX${dayKey.replaceAll('-', '')}001`,
        direction: 'credito',
        amountCents: 4_500,
        occurredAt: new Date(entryBase.getTime() - 2 * 3_600_000).toISOString(),
        description: 'Pix recebido (sandbox) - Venda Livraria GEEF',
        counterpartyName: 'Leitor Sintético Sandbox',
        paymentMethod: 'pix',
      },
      {
        externalId: `MOCK-ST-${dayKey}-PIX-002`,
        endToEndId: `E16501555${dayKey.replaceAll('-', '')}0002MOCK`,
        txid: `GEEFMOCKPIX${dayKey.replaceAll('-', '')}002`,
        direction: 'credito',
        amountCents: 8_990,
        occurredAt: new Date(entryBase.getTime() - 3_600_000).toISOString(),
        description: 'Pix recebido (sandbox) - Kit Obras Básicas',
        counterpartyName: 'Apoio Livraria Sandbox',
        paymentMethod: 'pix',
      },
      {
        externalId: `MOCK-ST-${dayKey}-FEE-001`,
        endToEndId: null,
        txid: null,
        direction: 'debito',
        amountCents: 350,
        occurredAt: new Date(entryBase.getTime() - 1_800_000).toISOString(),
        description: 'Tarifa bancária simulada (sandbox)',
        counterpartyName: 'Stone Pagamentos S.A.',
        paymentMethod: 'tarifa',
      },
    ];

    if (Number.isNaN(fromDate.getTime())) return sample;
    return sample.filter((item) => new Date(item.occurredAt).getTime() >= fromDate.getTime() - 86_400_000);
  }

  async createPixCharge(request: PixChargeRequest): Promise<PixChargeResult> {
    if (!request.movementId.trim()) {
      throw new Error('Identificador da venda é obrigatório para gerar cobrança Pix.');
    }
    if (!Number.isInteger(request.amountCents) || request.amountCents <= 0) {
      throw new Error('Valor da cobrança Pix deve ser um inteiro positivo em centavos.');
    }

    const txid = buildDeterministicTxid(request.movementId.trim());
    const expiresInSeconds = Math.max(60, Math.min(86_400, request.expiresInSeconds ?? DEFAULT_PIX_EXPIRATION_SECONDS));
    const expiresAt = new Date(Date.now() + expiresInSeconds * 1000).toISOString();

    return {
      txid,
      copyPasteCode: buildMockPixCopyPaste(txid, request.amountCents),
      expiresAt,
      status: 'ativa',
      provider: 'stone',
      mode: 'mock',
    };
  }
}
