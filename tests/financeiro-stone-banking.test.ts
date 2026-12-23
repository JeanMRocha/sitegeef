import { createHmac } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { MockStoneProvider } from '@/lib/financeiro/banking/mock-stone-provider';
import { getBankingProvider, resolveStoneProviderMode } from '@/lib/financeiro/banking/provider-factory';
import {
  calculateReconciliationSummary,
  centsToReais,
  findReconciliationCandidates,
  reaisToCents,
  verifyStoneWebhookSignature,
} from '@/lib/financeiro/banking/reconciliation';
import { StoneOpenBankProvider } from '@/lib/financeiro/banking/stone-openbank-provider';

const originalMode = process.env.STONE_PROVIDER_MODE;

afterEach(() => {
  if (originalMode === undefined) {
    delete process.env.STONE_PROVIDER_MODE;
  } else {
    process.env.STONE_PROVIDER_MODE = originalMode;
  }
});

describe('Camada Banking Stone', () => {
  it('resolve modo mock por padrão e stone_openbank quando configurado', () => {
    expect(resolveStoneProviderMode(undefined)).toBe('mock');
    expect(resolveStoneProviderMode('STONE_OPENBANK')).toBe('stone_openbank');
    expect(getBankingProvider('mock').getMode()).toBe('mock');
    expect(getBankingProvider('stone_openbank').getMode()).toBe('stone_openbank');
  });

  it('MockStoneProvider retorna saldo, extrato e cobrança Pix determinística', async () => {
    const provider = new MockStoneProvider();
    expect(provider.isConfigured()).toBe(true);

    const balance = await provider.getBalance();
    expect(balance.provider).toBe('stone');
    expect(balance.mode).toBe('mock');
    expect(balance.totalCents).toBe(balance.availableCents + balance.blockedCents);

    const entries = await provider.listStatement('2026-12-16T00:00:00Z', '2026-12-23T23:59:59Z');
    expect(entries.length).toBeGreaterThanOrEqual(2);
    expect(entries.some((item) => item.direction === 'credito')).toBe(true);
    expect(entries.some((item) => item.direction === 'debito')).toBe(true);

    const chargeA = await provider.createPixCharge({
      movementId: 'mov-123',
      amountCents: 4590,
      description: 'Venda de teste',
    });
    const chargeB = await provider.createPixCharge({
      movementId: 'mov-123',
      amountCents: 4590,
      description: 'Venda de teste',
    });
    expect(chargeA.txid).toBe(chargeB.txid);
    expect(chargeA.copyPasteCode).toContain('br.gov.bcb.pix');
  });

  it('StoneOpenBankProvider falha rápido quando não configurado', async () => {
    const provider = new StoneOpenBankProvider(null);
    expect(provider.isConfigured()).toBe(false);
    await expect(provider.getBalance()).rejects.toThrow('Stone OpenBank não configurado');
    await expect(provider.listStatement('2026-12-01T00:00:00Z', '2026-12-23T00:00:00Z')).rejects.toThrow(
      'Stone OpenBank não configurado',
    );
    await expect(
      provider.createPixCharge({ movementId: 'm1', amountCents: 1000, description: 'Teste' }),
    ).rejects.toThrow('Stone OpenBank não configurado');
  });

  it('converte centavos/reais e encontra candidatos de conciliação priorizando txid', () => {
    expect(centsToReais(154280)).toBe(1542.8);
    expect(reaisToCents(89.9)).toBe(8990);

    const entry = {
      id: 'ext-1',
      transacao_externa_id: 'ST-001',
      txid: 'GEEFTXID001',
      end_to_end_id: null,
      tipo: 'credito' as const,
      valor: 45,
      data_transacao: '2026-12-23T14:00:00Z',
      descricao: 'Pix recebido',
      status_conciliacao: 'pendente' as const,
    };

    const candidates = findReconciliationCandidates(entry, [
      {
        id: 'mov-data',
        tipo: 'entrada',
        valor: 45,
        data: '2026-12-23',
        descricao: 'Venda balcão',
      },
      {
        id: 'mov-txid',
        tipo: 'entrada',
        valor: 45,
        data: '2026-12-20',
        descricao: 'Venda de livro (Pix Stone GEEFTXID001): O Livro dos Espíritos',
      },
      {
        id: 'mov-saida',
        tipo: 'saida',
        valor: 45,
        data: '2026-12-23',
        descricao: 'Saída qualquer',
      },
    ]);

    expect(candidates.map((item) => item.movimentoId)).toEqual(['mov-txid', 'mov-data']);
    expect(candidates[0].confidence).toBe('alta');
    expect(candidates[0].reason).toBe('txid_ou_e2e_exato');
    expect(candidates[1].confidence).toBe('media');
  });

  it('calcula resumo de conciliação e valida assinatura HMAC do webhook', () => {
    const summary = calculateReconciliationSummary(100_000, 950, [
      { status_conciliacao: 'pendente', tipo: 'credito', valor: 50 },
      { status_conciliacao: 'conciliado', tipo: 'debito', valor: 10 },
    ]);
    expect(summary.differenceCents).toBe(5_000);
    expect(summary.pendingEntriesCount).toBe(1);
    expect(summary.pendingCreditsCents).toBe(5_000);
    expect(summary.isBalanced).toBe(false);

    const secret = 'segredo-webhook-teste';
    const rawBody = JSON.stringify({ txid: 'GEEFTXID123', amount_cents: 4500 });
    const signature = createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');

    expect(verifyStoneWebhookSignature(rawBody, signature, secret)).toBe(true);
    expect(verifyStoneWebhookSignature(rawBody, `sha256=${signature}`, secret)).toBe(true);
    expect(verifyStoneWebhookSignature(rawBody, 'invalid', secret)).toBe(false);
    expect(verifyStoneWebhookSignature(rawBody, signature, 'outro-segredo')).toBe(false);
    expect(verifyStoneWebhookSignature(rawBody, signature, undefined)).toBe(false);
  });
});
