import { describe, expect, it } from 'vitest';
import { buildSerialIssuePageHref, clampSerialIssuePage, getSerialIssuePageCount, normalizeSerialIssuePage, normalizeSerialIssueStatus, normalizeSerialSubscriptionId, SERIAL_ISSUE_PAGE_SIZE } from '@/lib/biblioteca/serial-issue-pagination';

describe('paginação de fascículos seriados', () => {
  it('normaliza páginas inválidas e mantém o índice dentro do limite seguro', () => {
    expect(normalizeSerialIssuePage(Number.NaN)).toBe(1);
    expect(normalizeSerialIssuePage(0)).toBe(1);
    expect(normalizeSerialIssuePage(2.5)).toBe(1);
    expect(normalizeSerialIssuePage(1_000_001)).toBe(1_000_000);
  });

  it('calcula páginas a partir do total sem deixar uma tela sem paginação', () => {
    expect(getSerialIssuePageCount(0)).toBe(1);
    expect(getSerialIssuePageCount(SERIAL_ISSUE_PAGE_SIZE)).toBe(1);
    expect(getSerialIssuePageCount(SERIAL_ISSUE_PAGE_SIZE + 1)).toBe(2);
  });

  it('redireciona índices além do fim para a última página existente', () => {
    expect(clampSerialIssuePage(8, 3)).toBe(3);
    expect(clampSerialIssuePage(2, 3)).toBe(2);
  });

  it('valida a situação e o UUID da assinatura recebidos pela URL', () => {
    expect(normalizeSerialIssueStatus('atrasados')).toBe('atrasados');
    expect(normalizeSerialIssueStatus('qualquer')).toBe('todas');
    expect(normalizeSerialSubscriptionId('11111111-1111-4111-8111-111111111111')).toBe('11111111-1111-4111-8111-111111111111');
    expect(normalizeSerialSubscriptionId('id inválido')).toBeNull();
  });

  it('mantém filtros de relatório e fascículo ao trocar de página', () => {
    expect(buildSerialIssuePageHref({
      inicio: '2026-01-01',
      fim: '2026-01-31',
      situacao_fasciculo: 'atrasados',
      assinatura: '11111111-1111-4111-8111-111111111111',
    }, 3)).toBe('/admin/biblioteca/seriados?inicio=2026-01-01&fim=2026-01-31&situacao_fasciculo=atrasados&assinatura=11111111-1111-4111-8111-111111111111&fasciculos=3');
  });
});
