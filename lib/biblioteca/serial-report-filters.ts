export type SerialReportFilters = { start?: string | null; end?: string | null };

export class SerialReportFilterError extends Error {}

function normalizeDate(value: string | null | undefined) {
  const date = value?.trim();
  if (!date) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new SerialReportFilterError('Informe datas no formato AAAA-MM-DD.');
  const parsed = new Date(`${date}T00:00:00.000Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    throw new SerialReportFilterError('Informe uma data válida.');
  }
  return date;
}

export function parseSerialReportFilters(filters: SerialReportFilters = {}) {
  const start = normalizeDate(filters.start);
  const end = normalizeDate(filters.end);
  if (start && end && start > end) throw new SerialReportFilterError('A data inicial deve ser anterior ou igual à final.');
  return { start, end };
}

export function serializeSerialSupplierCsv(rows: Array<Record<string, unknown>>) {
  const headers = ['fornecedor', 'assinaturas', 'fasciculos_esperados', 'recebidos', 'pendentes', 'atrasados', 'taxa_recebimento', 'atraso_medio_dias', 'atraso_mediano_dias'];
  const cell = (value: unknown) => {
    const raw = String(value ?? '');
    const safe = /^[\t\r=+\-@]/.test(raw) ? `'${raw}` : raw;
    return `"${safe.replaceAll('"', '""')}"`;
  };
  return [headers, ...rows.map((row) => headers.map((header) => row[header]))]
    .map((row) => row.map(cell).join(','))
    .join('\r\n');
}
