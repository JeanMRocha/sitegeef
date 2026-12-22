export const SERIAL_ISSUE_PAGE_SIZE = 50;

export function normalizeSerialIssuePage(value: number): number {
  return Number.isSafeInteger(value) ? Math.max(1, Math.min(value, 1_000_000)) : 1;
}

export function getSerialIssuePageCount(total: number): number {
  return Math.max(1, Math.ceil(Math.max(0, total) / SERIAL_ISSUE_PAGE_SIZE));
}

export function clampSerialIssuePage(page: number, pageCount: number): number {
  return Math.min(normalizeSerialIssuePage(page), Math.max(1, pageCount));
}
