export type BibliotecaReportFilters = {
  from?: string;
  to?: string;
  locationId?: string;
  subjectId?: string;
};

export class BibliotecaReportFilterError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BibliotecaReportFilterError';
  }
}

export function validateBibliotecaReportFilters(filters: BibliotecaReportFilters) {
  for (const value of [filters.from, filters.to]) {
    const date = value ? new Date(`${value}T00:00:00Z`) : null;
    if (value && (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !date || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value)) {
      throw new BibliotecaReportFilterError('Informe datas válidas para o relatório.');
    }
  }
  if (filters.from && filters.to && filters.from > filters.to) {
    throw new BibliotecaReportFilterError('A data inicial deve vir antes da data final.');
  }
  for (const value of [filters.locationId, filters.subjectId]) {
    if (value && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) {
      throw new BibliotecaReportFilterError('Selecione uma localização ou assunto válido.');
    }
  }
}
