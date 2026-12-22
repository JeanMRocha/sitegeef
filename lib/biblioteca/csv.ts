export function escapeBibliotecaCsvCell(value: unknown) {
  const raw = String(value ?? '');
  const safe = /^[\t\r=+\-@]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function serializeBibliotecaCsv(rows: unknown[][]) {
  return `\uFEFF${rows.map((row) => row.map(escapeBibliotecaCsvCell).join(',')).join('\r\n')}`;
}
