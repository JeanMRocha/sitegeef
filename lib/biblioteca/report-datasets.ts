export const bibliotecaReportDatasets = [
  { id: 'acervo', label: 'Acervo e circulação' },
  { id: 'gerais', label: 'Indicadores gerais atuais' },
  { id: 'atrasados', label: 'Empréstimos atrasados' },
  { id: 'abertos', label: 'Empréstimos em aberto' },
  { id: 'tendencias', label: 'Tendências mensais de circulação' },
  { id: 'associacao', label: 'Circulação por situação de associação' },
  { id: 'financeiro', label: 'Financeiro da circulação' },
  { id: 'inventario', label: 'Inventário do acervo' },
  { id: 'seriados', label: 'Assinaturas e fascículos' },
  { id: 'aquisicoes', label: 'Aquisições (resumo operacional)' },
] as const;

export type BibliotecaReportDataset = (typeof bibliotecaReportDatasets)[number]['id'];

export const bibliotecaReportMetrics = [
  { id: 'obrasAtivas', label: 'Obras ativas', dataset: 'acervo' },
  { id: 'exemplaresTotal', label: 'Exemplares no acervo', dataset: 'acervo' },
  { id: 'exemplaresDisponiveis', label: 'Disponíveis', dataset: 'acervo' },
  { id: 'exemplaresEmprestados', label: 'Emprestados', dataset: 'acervo' },
  { id: 'exemplaresReservados', label: 'Reservados', dataset: 'acervo' },
  { id: 'exemplaresDanificadosOuPerdidos', label: 'Danificados ou perdidos', dataset: 'acervo' },
  { id: 'emprestimosAbertosCount', label: 'Empréstimos em aberto', dataset: 'acervo' },
  { id: 'emprestimosAtrasadosCount', label: 'Empréstimos atrasados', dataset: 'acervo' },
  { id: 'reservasAguardando', label: 'Reservas aguardando', dataset: 'gerais' },
  { id: 'associadosAtivos', label: 'Associações ativas', dataset: 'gerais' },
  { id: 'multasPendentes', label: 'Multas pendentes', dataset: 'gerais' },
  { id: 'disponibilidadePercentual', label: 'Disponibilidade do acervo (%)', dataset: 'acervo' },
  { id: 'reservasPercentual', label: 'Exemplares reservados (%)', dataset: 'acervo' },
  { id: 'atrasoPercentual', label: 'Empréstimos atrasados (%)', dataset: 'acervo' },
] as const;

export type BibliotecaReportMetric = (typeof bibliotecaReportMetrics)[number]['id'];

export function normalizeBibliotecaReportMetrics(value: unknown): BibliotecaReportMetric[] {
  if (!Array.isArray(value)) return bibliotecaReportMetrics.map(({ id }) => id);
  const allowed = new Set<string>(bibliotecaReportMetrics.map(({ id }) => id));
  const selected = [...new Set(value.filter((item): item is string => typeof item === 'string' && allowed.has(item)))];
  return selected as BibliotecaReportMetric[];
}

export function parseBibliotecaReportMetrics(value: unknown): BibliotecaReportMetric[] {
  if (value === undefined || value === null) return bibliotecaReportMetrics.map(({ id }) => id);
  if (value === '') return [];
  if (typeof value !== 'string') return normalizeBibliotecaReportMetrics(value);
  return normalizeBibliotecaReportMetrics(value.split(','));
}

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
