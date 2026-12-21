import { describe, expect, it } from 'vitest';
import { BibliotecaInventoryFilterError, inventoryDateExclusiveEnd, validateBibliotecaInventoryFilters } from '@/lib/biblioteca/inventory-filters';

describe('filtros do histórico de inventários', () => {
  it('valida estado, período e número de página', () => {
    expect(validateBibliotecaInventoryFilters({ state: 'concluido', from: '2026-12-01', to: '2026-12-21', page: '2' }))
      .toEqual({ state: 'concluido', from: '2026-12-01', to: '2026-12-21', page: 2 });
  });

  it('rejeita estados não permitidos, datas inválidas e períodos invertidos', () => {
    expect(() => validateBibliotecaInventoryFilters({ state: 'apagado' })).toThrow(BibliotecaInventoryFilterError);
    expect(() => validateBibliotecaInventoryFilters({ from: '2026-02-30' })).toThrow('Informe datas válidas');
    expect(() => validateBibliotecaInventoryFilters({ from: '2026-12-21', to: '2026-12-01' })).toThrow('data inicial');
  });

  it('usa limite final exclusivo no dia seguinte para incluir todo o último dia', () => {
    expect(inventoryDateExclusiveEnd('2026-12-21')).toBe('2026-12-22T00:00:00.000Z');
  });
});
