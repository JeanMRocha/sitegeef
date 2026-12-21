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

  it('permite à Biblioteca criar idiomas pelo cadastro controlado', async () => {
    requireModuleAccess.mockResolvedValue(undefined);
    const insert = vi.fn().mockResolvedValue({ error: null });
    const from = vi.fn().mockReturnValue({ insert });
    createClient.mockResolvedValue({ from });
    const formData = new FormData();
    formData.set('nome', 'Francês');

    await createCatalogReference('idiomas', formData);

    expect(from).toHaveBeenCalledWith('catalogo_idiomas');
    expect(insert).toHaveBeenCalledWith({ nome: 'Francês' });
  });

  it('permite à Biblioteca criar séries com descrição opcional', async () => {
    requireModuleAccess.mockResolvedValue(undefined);
    const insert = vi.fn().mockResolvedValue({ error: null });
    const from = vi.fn().mockReturnValue({ insert });
    createClient.mockResolvedValue({ from });
    const formData = new FormData();
    formData.set('nome', 'Coleção de estudos');
    formData.set('descricao', 'Obras sequenciais');

    await createCatalogReference('series', formData);

    expect(from).toHaveBeenCalledWith('catalogo_series');
    expect(insert).toHaveBeenCalledWith({ nome: 'Coleção de estudos', descricao: 'Obras sequenciais' });
  });
});
