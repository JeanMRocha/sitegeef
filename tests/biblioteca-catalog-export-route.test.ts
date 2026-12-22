import { beforeEach, describe, expect, it, vi } from 'vitest';

const { requireModuleAccess, createServiceRoleClient } = vi.hoisted(() => ({
  requireModuleAccess: vi.fn(),
  createServiceRoleClient: vi.fn(),
}));

vi.mock('@/lib/auth/permissions', () => ({ requireModuleAccess }));
vi.mock('@/lib/supabase/service-role', () => ({ createServiceRoleClient }));

import { GET } from '@/app/api/admin/biblioteca/catalogo/exportar/route';

describe('exportação administrativa do catálogo da Biblioteca', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireModuleAccess.mockResolvedValue(undefined);
    createServiceRoleClient.mockReturnValue({ from: vi.fn() });
  });

  it('valida o tipo de exportação antes de consultar o banco', async () => {
    const response = await GET(new Request('http://localhost/api/admin/biblioteca/catalogo/exportar?tipo=desconhecido'));
    expect(response.status).toBe(400);
    expect(createServiceRoleClient).not.toHaveBeenCalled();
  });

  it('bloqueia quem não tem acesso à Biblioteca', async () => {
    requireModuleAccess.mockRejectedValue(new Error('Access denied: pode_biblioteca required'));
    const response = await GET(new Request('http://localhost/api/admin/biblioteca/catalogo/exportar?tipo=bibliografia'));
    expect(response.status).toBe(403);
    expect(createServiceRoleClient).not.toHaveBeenCalled();
  });
});
