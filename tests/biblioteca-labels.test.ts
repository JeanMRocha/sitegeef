import { beforeEach, describe, expect, it, vi } from 'vitest';
import { code39Bars } from '@/lib/biblioteca/code39';

const { requireModuleAccess, createClient } = vi.hoisted(() => ({
  requireModuleAccess: vi.fn(),
  createClient: vi.fn(),
}));
vi.mock('@/lib/auth/permissions', () => ({ requireModuleAccess }));
vi.mock('@/lib/supabase/server', () => ({ createClient }));

import { getExemplarLabels } from '@/app/admin/biblioteca/etiquetas/actions';

describe('etiquetas Code 39', () => {
  it('codifica códigos de exemplares com início e fim', () => {
    const result = code39Bars('geef-001');
    expect(result.bars.length).toBe(50);
    expect(result.width).toBeGreaterThan(0);
    expect(result.bars[0]).toEqual({ x: 0, width: 1 });
    expect(code39Bars('GEEF-BIB-00000001').bars.length).toBeGreaterThan(0);
  });

  it('recusa caracteres não representáveis e códigos excessivos', () => {
    expect(() => code39Bars('BIB_001')).toThrow('incompatíveis com Code 39');
    expect(() => code39Bars('A'.repeat(81))).toThrow('incompatíveis com Code 39');
  });
});

describe('segurança das etiquetas da Biblioteca', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireModuleAccess.mockRejectedValue(new Error('Access denied'));
  });

  it('bloqueia a consulta antes de acessar exemplares', async () => {
    await expect(getExemplarLabels()).rejects.toThrow('Access denied');
    expect(requireModuleAccess).toHaveBeenCalledWith('pode_biblioteca_consultar', ['bibliotecario']);
    expect(createClient).not.toHaveBeenCalled();
  });
});
