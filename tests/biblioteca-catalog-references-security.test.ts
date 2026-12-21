import { beforeEach, describe, expect, it, vi } from 'vitest';

const { requireModuleAccess, createClient } = vi.hoisted(() => ({
  requireModuleAccess: vi.fn(),
  createClient: vi.fn(),
}));

vi.mock('@/lib/auth/permissions', () => ({ requireModuleAccess }));
vi.mock('@/lib/supabase/server', () => ({ createClient }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

import { createCatalogReference, getCatalogReferences, setCatalogReferenceActive } from '@/app/admin/biblioteca/cadastros/actions';

describe('segurança dos cadastros normalizados do catálogo', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireModuleAccess.mockRejectedValue(new Error('Access denied'));
  });

  it.each([
    ['consulta de autoridades', () => getCatalogReferences()],
    ['criação de autoridade', () => createCatalogReference('autores', new FormData())],
    ['desativação de autoridade', () => setCatalogReferenceActive('autores', 'author-id', false)],
  ])('bloqueia %s antes de acessar o banco', async (_label, action) => {
    await expect(action()).rejects.toThrow('Access denied');
    expect(requireModuleAccess).toHaveBeenCalledWith('pode_biblioteca', ['bibliotecario']);
    expect(createClient).not.toHaveBeenCalled();
  });
});
