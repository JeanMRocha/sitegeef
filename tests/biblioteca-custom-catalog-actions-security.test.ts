import { beforeEach, describe, expect, it, vi } from 'vitest';

const { requireModuleAccess, createClient } = vi.hoisted(() => ({ requireModuleAccess: vi.fn(), createClient: vi.fn() }));
vi.mock('@/lib/auth/permissions', () => ({ requireModuleAccess }));
vi.mock('@/lib/supabase/server', () => ({ createClient }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));

import { createCustomCatalogField, getWorkCustomFields, setWorkCustomFields, updateCustomCatalogFieldVisibility } from '@/app/admin/biblioteca/campos/actions';

describe('segurança de campos personalizados de catálogo', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireModuleAccess.mockRejectedValue(new Error('Access denied'));
  });

  it.each([
    ['criação', () => createCustomCatalogField(new FormData()), 'pode_biblioteca_operar'],
    ['consulta de obra', () => getWorkCustomFields('work-id'), 'pode_biblioteca_consultar'],
    ['edição de obra', () => setWorkCustomFields('work-id', {}), 'pode_biblioteca_operar'],
    ['alteração de visibilidade', () => updateCustomCatalogFieldVisibility('field-id', true, true), 'pode_biblioteca_operar'],
  ])('bloqueia %s antes do banco', async (_label, action, permission) => {
    await expect(action()).rejects.toThrow('Access denied');
    expect(requireModuleAccess).toHaveBeenCalledWith(permission, ['bibliotecario']);
    expect(createClient).not.toHaveBeenCalled();
  });

  it('valida os valores ativos e grava-os pela RPC transacional', async () => {
    requireModuleAccess.mockResolvedValue(undefined);
    const eq = vi.fn().mockResolvedValue({ data: [{ id: '11111111-1111-4111-8111-111111111111', tipo: 'selecao', opcoes: ['A', 'B'] }], error: null });
    const inFilter = vi.fn(() => ({ eq }));
    const select = vi.fn(() => ({ in: inFilter }));
    const from = vi.fn(() => ({ select }));
    const rpc = vi.fn().mockResolvedValue({ error: null });
    createClient.mockResolvedValue({ from, rpc });

    await setWorkCustomFields('22222222-2222-4222-8222-222222222222', { '11111111-1111-4111-8111-111111111111': 'B' });

    expect(rpc).toHaveBeenCalledWith('library_set_work_custom_fields', {
      p_obra_id: '22222222-2222-4222-8222-222222222222',
      p_values: { '11111111-1111-4111-8111-111111111111': 'B' },
    });
  });
});
