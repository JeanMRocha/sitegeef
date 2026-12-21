export const INVENTORY_STATES = ['em_andamento', 'concluido', 'cancelado'] as const;
export type BibliotecaInventoryState = typeof INVENTORY_STATES[number];
export type BibliotecaInventoryFilters = {
  state?: string;
  from?: string;
  to?: string;
  page?: string;
};

export class BibliotecaInventoryFilterError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BibliotecaInventoryFilterError';
  }
}

function isValidDate(value: string) {
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function validateBibliotecaInventoryFilters(filters: BibliotecaInventoryFilters) {
  const state = filters.state || '';
  if (state && !INVENTORY_STATES.includes(state as BibliotecaInventoryState)) {
    throw new BibliotecaInventoryFilterError('Selecione um estado de inventário válido.');
  }
  if ((filters.from && !isValidDate(filters.from)) || (filters.to && !isValidDate(filters.to))) {
    throw new BibliotecaInventoryFilterError('Informe datas válidas para o histórico.');
  }
  if (filters.from && filters.to && filters.from > filters.to) {
    throw new BibliotecaInventoryFilterError('A data inicial deve vir antes da data final.');
  }
  const page = filters.page ? Number(filters.page) : 1;
  if (!Number.isInteger(page) || page < 1 || page > 100_000) {
    throw new BibliotecaInventoryFilterError('Número de página inválido.');
  }
  return { state: state as BibliotecaInventoryState | '', from: filters.from, to: filters.to, page };
}

export function inventoryDateExclusiveEnd(value: string) {
  const date = new Date(`${value}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString();
}
