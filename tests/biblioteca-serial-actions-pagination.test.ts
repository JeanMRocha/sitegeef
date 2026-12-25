import { beforeEach, describe, expect, it, vi } from 'vitest';

const { requireModuleAccess, createClient, getSerialFrequencies } = vi.hoisted(() => ({
  requireModuleAccess: vi.fn(),
  createClient: vi.fn(),
  getSerialFrequencies: vi.fn(),
}));

vi.mock('@/lib/auth/permissions', () => ({ requireModuleAccess }));
vi.mock('@/lib/supabase/server', () => ({ createClient }));
vi.mock('@/app/admin/biblioteca/seriados/frequencias/actions', () => ({ getSerialFrequencies }));

import { getSeriados } from '@/app/admin/biblioteca/seriados/actions';
import { getSerialCurrentDate } from '@/lib/biblioteca/serial-issue-pagination';

function query(result: unknown, ranges: number[][] = [], filters: string[][] = []) {
  const builder: Record<string, unknown> = {};
  for (const method of ['select', 'order', 'limit']) {
    builder[method] = vi.fn(() => builder);
  }
  builder.eq = vi.fn((field: string, value: string) => { filters.push(['eq', field, value]); return builder; });
  builder.lt = vi.fn((field: string, value: string) => { filters.push(['lt', field, value]); return builder; });
  builder.range = vi.fn((from: number, to: number) => {
    ranges.push([from, to]);
    return builder;
  });
  builder.then = (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) => Promise.resolve(result).then(resolve, reject);
  return builder;
}

describe('consulta paginada de fascículos seriados', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireModuleAccess.mockResolvedValue(undefined);
    getSerialFrequencies.mockResolvedValue([]);
  });

  it('consulta 50 itens na página escolhida e preserva a contagem total', async () => {
    const ranges: number[][] = [];
    createClient.mockResolvedValue({
      from: (table: string) => query({
        data: table === 'biblioteca_fasciculos_seriados' ? [{ id: 'issue-51' }] : [],
        count: table === 'biblioteca_fasciculos_seriados' ? 101 : null,
        error: null,
      }, table === 'biblioteca_fasciculos_seriados' ? ranges : []),
      rpc: () => query({ data: [], error: null }),
    });

    const result = await getSeriados({}, 2);

    expect(ranges).toEqual([[50, 99]]);
    expect(result).toMatchObject({ issueTotal: 101, issuePage: 2, issuePageSize: 50, issues: [{ id: 'issue-51' }] });
  });

  it('limita pedido de página além do histórico à última página existente', async () => {
    const ranges: number[][] = [];
    createClient.mockResolvedValue({
      from: (table: string) => query({
        data: table === 'biblioteca_fasciculos_seriados' ? [{ id: 'issue-101' }] : [],
        count: table === 'biblioteca_fasciculos_seriados' ? 101 : null,
        error: null,
      }, table === 'biblioteca_fasciculos_seriados' ? ranges : []),
      rpc: () => query({ data: [], error: null }),
    });

    const result = await getSeriados({}, 7);

    expect(ranges).toEqual([[300, 349], [100, 149]]);
    expect(result).toMatchObject({ issueTotal: 101, issuePage: 3, issues: [{ id: 'issue-101' }] });
  });

  it('aplica filtros de atraso e assinatura no PostgreSQL antes da paginação', async () => {
    const ranges: number[][] = [];
    const filters: string[][] = [];
    const subscriptionId = '11111111-1111-4111-8111-111111111111';
    createClient.mockResolvedValue({
      from: (table: string) => query({ data: [], count: table === 'biblioteca_fasciculos_seriados' ? 4 : null, error: null },
        table === 'biblioteca_fasciculos_seriados' ? ranges : [], table === 'biblioteca_fasciculos_seriados' ? filters : []),
      rpc: () => query({ data: [], error: null }),
    });

    const result = await getSeriados({}, 1, { status: 'atrasados', subscriptionId });

    expect(filters).toEqual([
      ['eq', 'assinatura_id', subscriptionId],
      ['eq', 'situacao', 'previsto'],
      ['lt', 'previsto_para', getSerialCurrentDate()],
    ]);
    expect(ranges).toEqual([[0, 49]]);
    expect(result).toMatchObject({ issueStatus: 'atrasados', issueSubscriptionId: subscriptionId, issueTotal: 4 });
  });
});
