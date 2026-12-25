import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  requireModuleAccess: vi.fn(),
  createClient: vi.fn(),
  createServiceRoleClient: vi.fn(),
  rpc: vi.fn(),
  remove: vi.fn(),
  list: vi.fn(),
  update: vi.fn(),
  updatePayload: vi.fn(),
}));

vi.mock('@/lib/auth/permissions', () => ({ requireModuleAccess: mocks.requireModuleAccess }));
vi.mock('@/lib/supabase/server', () => ({ createClient: mocks.createClient }));
vi.mock('@/lib/supabase/service-role', () => ({ createServiceRoleClient: mocks.createServiceRoleClient }));

import { POST } from '@/app/api/admin/biblioteca/acervo-digital/remover-orfao/route';

const path = 'obra-qa/arquivo.pdf';

function createRequest(storagePath: unknown = path) {
  return new Request('http://localhost/api/admin/biblioteca/acervo-digital/remover-orfao', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ storage_path: storagePath }),
  });
}

function configure(overrides: { rpc?: { data: unknown; error: unknown }; removeError?: unknown; remaining?: unknown[]; listError?: unknown; updateError?: unknown } = {}) {
  mocks.rpc.mockResolvedValue(overrides.rpc ?? { data: 'audit-1', error: null });
  mocks.createClient.mockResolvedValue({ rpc: mocks.rpc });
  mocks.remove.mockResolvedValue({ error: overrides.removeError ?? null });
  mocks.list.mockResolvedValue({ data: overrides.remaining ?? [], error: overrides.listError ?? null });
  mocks.update.mockResolvedValue({ error: overrides.updateError ?? null });
  const auditQuery = { update: vi.fn((payload) => { mocks.updatePayload(payload); return { eq: mocks.update }; }) };
  mocks.createServiceRoleClient.mockReturnValue({
    from: vi.fn(() => auditQuery),
    storage: { from: vi.fn(() => ({ remove: mocks.remove, list: mocks.list })) },
  });
}

describe('remoção manual auditada de objetos órfãos', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireModuleAccess.mockResolvedValue({ id: 'operator-1' });
    configure();
  });

  it('remove apenas o caminho selecionado, confirma Storage e encerra a auditoria', async () => {
    const response = await POST(createRequest());
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ removed: true, audit: 'concluido' });
    expect(mocks.rpc).toHaveBeenCalledWith('biblioteca_iniciar_remocao_objeto_orfao', { p_storage_path: path });
    expect(mocks.remove).toHaveBeenCalledWith([path]);
    expect(mocks.update).toHaveBeenCalledWith('id', 'audit-1');
    expect(response.headers.get('cache-control')).toContain('no-store');
  });

  it('nega perfil sem operação antes de chamar o RPC ou Storage', async () => {
    mocks.requireModuleAccess.mockRejectedValue(new Error('Access denied: pode_biblioteca_operar required'));
    const response = await POST(createRequest());
    expect(response.status).toBe(403);
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.createServiceRoleClient).not.toHaveBeenCalled();
  });

  it('preserva objeto referenciado quando o RPC revalida a listagem', async () => {
    configure({ rpc: { data: null, error: { code: '23514', message: 'referenciado' } } });
    const response = await POST(createRequest());
    expect(response.status).toBe(409);
    expect(mocks.remove).not.toHaveBeenCalled();
  });

  it('registra falha do Storage sem declarar remoção concluída', async () => {
    configure({ removeError: new Error('storage indisponível') });
    const response = await POST(createRequest());
    expect(response.status).toBe(503);
    expect(mocks.update).toHaveBeenCalledWith('id', 'audit-1');
    await expect(response.json()).resolves.toMatchObject({ error: expect.stringContaining('histórico') });
  });

  it('mantém auditoria pendente se o objeto saiu mas não foi possível concluir o evento', async () => {
    configure({ updateError: new Error('database indisponível') });
    const response = await POST(createRequest());
    expect(response.status).toBe(202);
    await expect(response.json()).resolves.toMatchObject({ removed: true, audit: 'em_andamento' });
  });

  it('mantém estado pendente quando o Storage não permite confirmar a remoção', async () => {
    configure({ listError: new Error('verificação indisponível') });
    const response = await POST(createRequest());
    expect(response.status).toBe(503);
    expect(mocks.updatePayload).toHaveBeenCalledWith(expect.objectContaining({ resultado: 'em_andamento' }));
  });

  it('valida formato e tamanho do caminho antes de consultar Supabase', async () => {
    const response = await POST(createRequest('x'.repeat(1025)));
    expect(response.status).toBe(400);
    expect(mocks.createClient).not.toHaveBeenCalled();
  });
});
