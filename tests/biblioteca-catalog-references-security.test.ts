import { beforeEach, describe, expect, it, vi } from 'vitest';

const { requireModuleAccess, createClient } = vi.hoisted(() => ({
  requireModuleAccess: vi.fn(),
  createClient: vi.fn(),
}));

vi.mock('@/lib/auth/permissions', () => ({ requireModuleAccess }));
vi.mock('@/lib/supabase/server', () => ({ createClient }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));

import { createCatalogReference, getCatalogReferences, getWorkMarkers, setCatalogReferenceActive, setWorkMarkers } from '@/app/admin/biblioteca/cadastros/actions';

describe('segurança dos cadastros normalizados do catálogo', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireModuleAccess.mockRejectedValue(new Error('Access denied'));
  });

  it.each([
    ['consulta de autoridades', () => getCatalogReferences(), 'pode_biblioteca_consultar'],
    ['criação de autoridade', () => createCatalogReference('autores', new FormData()), 'pode_biblioteca_operar'],
    ['desativação de autoridade', () => setCatalogReferenceActive('autores', 'author-id', false), 'pode_biblioteca_operar'],
    ['consulta dos marcadores da obra', () => getWorkMarkers('work-id'), 'pode_biblioteca_consultar'],
    ['alteração dos marcadores da obra', () => setWorkMarkers('work-id', []), 'pode_biblioteca_operar'],
  ])('bloqueia %s antes de acessar o banco', async (_label, action, permission) => {
    await expect(action()).rejects.toThrow('Access denied');
    expect(requireModuleAccess).toHaveBeenCalledWith(permission, ['bibliotecario']);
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

  it('cria marcadores com URL HTTPS validada', async () => {
    requireModuleAccess.mockResolvedValue(undefined);
    const insert = vi.fn().mockResolvedValue({ error: null });
    const from = vi.fn().mockReturnValue({ insert });
    createClient.mockResolvedValue({ from });
    const formData = new FormData();
    formData.set('nome', 'Leitura recomendada');
    formData.set('url', 'https://example.org/leitura');

    await createCatalogReference('marcadores', formData);

    expect(from).toHaveBeenCalledWith('catalogo_marcadores');
    expect(insert).toHaveBeenCalledWith({ nome: 'Leitura recomendada', url: 'https://example.org/leitura' });
  });

  it('rejeita URL insegura em marcador antes de acessar o banco', async () => {
    requireModuleAccess.mockResolvedValue(undefined);
    const formData = new FormData();
    formData.set('nome', 'Material externo');
    formData.set('url', 'javascript:alert(1)');

    await expect(createCatalogReference('marcadores', formData)).rejects.toThrow('somente URLs HTTP ou HTTPS');
    expect(createClient).not.toHaveBeenCalled();
  });
});
