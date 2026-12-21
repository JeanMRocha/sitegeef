export type SerialReportFilters = { start?: string | null; end?: string | null };

function normalizeDate(value: string | null | undefined) {
  const date = value?.trim();
  if (!date) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Informe datas no formato AAAA-MM-DD.');
  const parsed = new Date(`${date}T00:00:00.000Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    throw new Error('Informe uma data válida.');
  }
  return date;
}

export function parseSerialReportFilters(filters: SerialReportFilters = {}) {
  const start = normalizeDate(filters.start);
  const end = normalizeDate(filters.end);
  if (start && end && start > end) throw new Error('A data inicial deve ser anterior ou igual à final.');
  return { start, end };
}
