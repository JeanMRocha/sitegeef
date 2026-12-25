import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  requireModuleAccess: vi.fn(),
  createClient: vi.fn(),
  rpc: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock('@/lib/auth/permissions', () => ({ requireModuleAccess: mocks.requireModuleAccess }));
vi.mock('@/lib/supabase/server', () => ({ createClient: mocks.createClient }));
vi.mock('next/cache', () => ({ revalidatePath: mocks.revalidatePath }));

import { POST } from '@/app/api/admin/biblioteca/acervo-digital/[id]/reparar-metadados/route';

const documentId = '11111111-1111-4111-8111-111111111111';

describe('reparo manual de metadados do acervo digital', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireModuleAccess.mockResolvedValue(undefined);
    mocks.createClient.mockResolvedValue({ rpc: mocks.rpc });
    mocks.rpc.mockResolvedValue({ data: { atualizado: true }, error: null });
  });

  it('exige permissão de operação e chama a RPC auditável', async () => {
    const response = await POST(new Request('http://localhost/api', { method: 'POST' }), { params: Promise.resolve({ id: documentId }) });

    expect(response.status).toBe(200);
    expect(mocks.requireModuleAccess).toHaveBeenCalledWith('pode_biblioteca_operar', ['bibliotecario']);
    expect(mocks.rpc).toHaveBeenCalledWith('biblioteca_reparar_metadados_storage', { p_documento_id: documentId });
    expect(mocks.revalidatePath).toHaveBeenCalledWith('/admin/biblioteca/acervo-digital/integridade');
  });

  it('rejeita identificadores inválidos antes de acessar o banco', async () => {
    const response = await POST(new Request('http://localhost/api', { method: 'POST' }), { params: Promise.resolve({ id: 'bad-id' }) });
    expect(response.status).toBe(404);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('traduz negação RBAC da rota e da RPC', async () => {
    mocks.requireModuleAccess.mockRejectedValueOnce(new Error('Access denied'));
    const routeDenied = await POST(new Request('http://localhost/api', { method: 'POST' }), { params: Promise.resolve({ id: documentId }) });
    expect(routeDenied.status).toBe(403);

    mocks.requireModuleAccess.mockResolvedValue(undefined);
    mocks.rpc.mockResolvedValueOnce({ data: null, error: { code: '42501', message: 'denied' } });
    const databaseDenied = await POST(new Request('http://localhost/api', { method: 'POST' }), { params: Promise.resolve({ id: documentId }) });
    expect(databaseDenied.status).toBe(403);
  });

  it('não transforma divergência inválida em erro interno', async () => {
    mocks.rpc.mockResolvedValueOnce({ data: null, error: { code: '23514', message: 'MIME não permitido.' } });
    const response = await POST(new Request('http://localhost/api', { method: 'POST' }), { params: Promise.resolve({ id: documentId }) });
    expect(response.status).toBe(422);
    await expect(response.json()).resolves.toEqual({ error: 'MIME não permitido.' });
  });
});
