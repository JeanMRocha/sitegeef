import { describe, expect, it } from 'vitest';
import { parseSerialReportFilters } from '@/lib/biblioteca/serial-report-filters';

describe('filtros do relatório de periódicos', () => {
  it('normaliza período opcional e datas inclusivas', () => {
    expect(parseSerialReportFilters({ start: '2026-01-05', end: '2026-01-31' })).toEqual({ start: '2026-01-05', end: '2026-01-31' });
    expect(parseSerialReportFilters()).toEqual({ start: null, end: null });
  });

  it('recusa datas malformadas, inexistentes e período invertido', () => {
    expect(() => parseSerialReportFilters({ start: '31/01/2026' })).toThrow('formato');
    expect(() => parseSerialReportFilters({ end: '2026-02-30' })).toThrow('data válida');
    expect(() => parseSerialReportFilters({ start: '2026-02-01', end: '2026-01-31' })).toThrow('anterior ou igual');
  });
});
