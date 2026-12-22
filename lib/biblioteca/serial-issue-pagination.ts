export const SERIAL_ISSUE_PAGE_SIZE = 50;
export const SERIAL_ISSUE_STATUSES = ['todas', 'previstos', 'atrasados', 'recebidos', 'cancelados'] as const;
export type SerialIssueStatus = (typeof SERIAL_ISSUE_STATUSES)[number];

export function normalizeSerialIssueStatus(value: unknown): SerialIssueStatus {
  return typeof value === 'string' && SERIAL_ISSUE_STATUSES.includes(value as SerialIssueStatus)
    ? value as SerialIssueStatus
    : 'todas';
}

export function normalizeSerialSubscriptionId(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const candidate = value.trim();
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(candidate)
    ? candidate
    : null;
}

export function getSerialCurrentDate(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function normalizeSerialIssuePage(value: number): number {
  return Number.isSafeInteger(value) ? Math.max(1, Math.min(value, 1_000_000)) : 1;
}

export function getSerialIssuePageCount(total: number): number {
  return Math.max(1, Math.ceil(Math.max(0, total) / SERIAL_ISSUE_PAGE_SIZE));
}

export function clampSerialIssuePage(page: number, pageCount: number): number {
  return Math.min(normalizeSerialIssuePage(page), Math.max(1, pageCount));
}

export function buildSerialIssuePageHref(
  params: { inicio?: string; fim?: string; situacao_fasciculo?: string; assinatura?: string },
  page: number,
): string {
  const query = new URLSearchParams();
  if (params.inicio) query.set('inicio', params.inicio);
  if (params.fim) query.set('fim', params.fim);
  if (params.situacao_fasciculo) query.set('situacao_fasciculo', normalizeSerialIssueStatus(params.situacao_fasciculo));
  const subscriptionId = normalizeSerialSubscriptionId(params.assinatura);
  if (subscriptionId) query.set('assinatura', subscriptionId);
  query.set('fasciculos', String(normalizeSerialIssuePage(page)));
  return `/admin/biblioteca/seriados?${query.toString()}`;
}
