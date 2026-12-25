import { beforeEach, describe, expect, it, vi } from 'vitest';

const { requireModuleAccess, createClient, rpc, maybeSingle } = vi.hoisted(() => ({
  requireModuleAccess: vi.fn(),
  createClient: vi.fn(),
  rpc: vi.fn(),
  maybeSingle: vi.fn(),
}));

vi.mock('@/lib/auth/permissions', () => ({ requireModuleAccess }));
vi.mock('@/lib/supabase/server', () => ({ createClient }));
vi.mock('@/lib/supabase/service-role', () => ({ createServiceRoleClient: vi.fn() }));
vi.mock('@/lib/admin/cache', () => ({ invalidateAdminBibliotecaCache: vi.fn() }));
vi.mock('@/lib/areas/invalidate-user-area', () => ({ invalidateUserAreaCache: vi.fn() }));

import { resolveBibliotecaPessoaPorCarteirinha } from '@/app/admin/biblioteca/actions';

describe('consulta de pessoa pela carteirinha no empréstimo', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireModuleAccess.mockResolvedValue(undefined);
    rpc.mockResolvedValue({ data: [], error: null });
    maybeSingle.mockResolvedValue({ data: null, error: null });
    createClient.mockResolvedValue({
      rpc,
      from: () => ({
        select: () => ({
          eq: () => ({ eq: () => ({ maybeSingle }) }),
        }),
      }),
    });
  });

  it('recusa código malformado antes de consultar os dados', async () => {
    const result = await resolveBibliotecaPessoaPorCarteirinha('BIB_001');
    expect(result).toEqual({ success: false, message: 'Informe um código de carteirinha válido.' });
    expect(createClient).not.toHaveBeenCalled();
  });

  it('resolve código de associação vigente para uma pessoa ativa', async () => {
    const today = new Date().toISOString().slice(0, 10);
    rpc.mockResolvedValue({ data: [{
      pessoa_id: 'person-1', nome: 'Leitor QA', codigo_cartao: 'GEEF-BIB-00000001',
      status: 'ativo', inicio_em: today, fim_em: null,
    }], error: null });
    maybeSingle.mockResolvedValue({ data: { id: 'person-1' }, error: null });

    const result = await resolveBibliotecaPessoaPorCarteirinha(' geef-bib-00000001 ');

    expect(rpc).toHaveBeenCalledWith('biblioteca_listar_associacoes_v2', { p_busca: 'GEEF-BIB-00000001' });
    expect(result).toEqual({
      success: true,
      person: { id: 'person-1', nome: 'Leitor QA' },
      vigency: 'Vigente',
    });
  });

  it('não inventa pessoa quando o código não existe', async () => {
    const result = await resolveBibliotecaPessoaPorCarteirinha('GEEF-BIB-00000001');
    expect(result).toEqual({ success: false, message: 'Carteirinha não encontrada.' });
    expect(maybeSingle).not.toHaveBeenCalled();
  });

  it('não seleciona pessoa inativa no cadastro GEEF', async () => {
    rpc.mockResolvedValue({ data: [{
      pessoa_id: 'person-1', nome: 'Leitor QA', codigo_cartao: 'GEEF-BIB-00000001',
      status: 'ativo', inicio_em: new Date().toISOString().slice(0, 10), fim_em: null,
    }], error: null });

    const result = await resolveBibliotecaPessoaPorCarteirinha('GEEF-BIB-00000001');
    expect(result).toEqual({ success: false, message: 'A pessoa não está ativa no cadastro GEEF.' });
  });
});
