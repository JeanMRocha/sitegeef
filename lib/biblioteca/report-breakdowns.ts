export const bibliotecaReportBreakdowns = [
  { id: 'assunto', label: 'Assunto / categoria' },
  { id: 'tipo_material', label: 'Tipo de material' },
  { id: 'colecao', label: 'Coleção' },
  { id: 'idioma', label: 'Idioma' },
  { id: 'serie', label: 'Série' },
  { id: 'classificacao', label: 'Classificação bibliográfica' },
  { id: 'localizacao', label: 'Localização' },
  { id: 'situacao', label: 'Situação do exemplar' },
] as const;

export type BibliotecaReportBreakdown = (typeof bibliotecaReportBreakdowns)[number]['id'];

export function parseBibliotecaReportBreakdown(value: unknown): BibliotecaReportBreakdown | null {
  if (typeof value !== 'string') return null;
  return bibliotecaReportBreakdowns.find((item) => item.id === value)?.id ?? null;
}
