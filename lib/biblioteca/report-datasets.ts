export const bibliotecaReportDatasets = [
  { id: 'acervo', label: 'Acervo e circulação' },
  { id: 'gerais', label: 'Indicadores gerais atuais' },
  { id: 'atrasados', label: 'Empréstimos atrasados' },
  { id: 'abertos', label: 'Empréstimos em aberto' },
] as const;

export type BibliotecaReportDataset = (typeof bibliotecaReportDatasets)[number]['id'];

export function normalizeBibliotecaReportDatasets(value: unknown): BibliotecaReportDataset[] {
  if (!Array.isArray(value)) return bibliotecaReportDatasets.map(({ id }) => id);
  const allowed = new Set<string>(bibliotecaReportDatasets.map(({ id }) => id));
  const selected = [...new Set(value.filter((item): item is string => typeof item === 'string' && allowed.has(item)))];
  return selected.length ? selected as BibliotecaReportDataset[] : ['acervo'];
}

export function parseBibliotecaReportDatasets(value: unknown): BibliotecaReportDataset[] {
  if (value === undefined || value === null || value === '') return bibliotecaReportDatasets.map(({ id }) => id);
  if (typeof value !== 'string') return normalizeBibliotecaReportDatasets(value);
  return normalizeBibliotecaReportDatasets(value.split(','));
}
