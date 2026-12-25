import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  requireModuleAccess: vi.fn(),
  createClient: vi.fn(),
  maybeSingle: vi.fn(),
  update: vi.fn(),
  delete: vi.fn(),
  rpc: vi.fn(),
  remove: vi.fn(),
  list: vi.fn(),
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
}));

vi.mock('@/lib/auth/permissions', () => ({ requireModuleAccess: mocks.requireModuleAccess }));
vi.mock('@/lib/supabase/server', () => ({ createClient: mocks.createClient }));
vi.mock('next/cache', async (importOriginal) => ({ ...(await importOriginal<typeof import('next/cache')>()), revalidatePath: mocks.revalidatePath, revalidateTag: mocks.revalidateTag }));

import { DELETE } from '@/app/api/admin/biblioteca/acervo-digital/[id]/route';

const id = '11111111-1111-4111-8111-111111111111';

function configure(overrides: { storageError?: unknown; deleteError?: unknown; listError?: unknown; remaining?: unknown[] } = {}) {
  mocks.maybeSingle.mockResolvedValue({ data: { id, storage_path: 'obra/arquivo.pdf' }, error: null });
  mocks.update.mockResolvedValue({ error: null });
  mocks.delete.mockResolvedValue({ error: overrides.deleteError ?? null });
  mocks.remove.mockResolvedValue({ error: overrides.storageError ?? null });
  mocks.list.mockResolvedValue({ data: overrides.remaining ?? [], error: overrides.listError ?? null });
  mocks.rpc.mockImplementation(async (name: string) => name === 'biblioteca_iniciar_remocao_documento_digital'
    ? { data: 'audit-1', error: null }
    : { data: true, error: null });
  mocks.createClient.mockResolvedValue({
    from: vi.fn(() => ({
      select: vi.fn(() => ({ eq: vi.fn().mockReturnThis(), maybeSingle: mocks.maybeSingle })),
      update: vi.fn(() => ({ eq: mocks.update })),
      delete: vi.fn(() => ({ eq: mocks.delete })),
    })),
    rpc: mocks.rpc,
    storage: { from: vi.fn(() => ({ remove: mocks.remove, list: mocks.list })) },
  });
}

describe('auditoria de exclusão de anexo digital', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireModuleAccess.mockResolvedValue({ id: 'operator-1' });
    configure();
  });

  it('abre auditoria antes de remover e registra sucesso após Storage e cadastro', async () => {
    const response = await DELETE(new Request('http://localhost/api', { method: 'DELETE' }), { params: Promise.resolve({ id }) });
    expect(response.status).toBe(204);
    expect(mocks.rpc).toHaveBeenNthCalledWith(1, 'biblioteca_iniciar_remocao_documento_digital', { p_documento_id: id });
    expect(mocks.rpc).toHaveBeenNthCalledWith(2, 'biblioteca_finalizar_remocao_documento_digital', {
      p_auditoria_id: 'audit-1', p_resultado: 'concluido', p_registro_removido: true, p_objeto_removido: true,
    });
    expect(mocks.remove).toHaveBeenCalledWith(['obra/arquivo.pdf']);
    expect(mocks.list).toHaveBeenCalledWith('obra', { limit: 2, search: 'arquivo.pdf' });
    expect(mocks.rpc.mock.invocationCallOrder[0]).toBeLessThan(mocks.remove.mock.invocationCallOrder[0]);
  });

  it('não chama Supabase para perfil sem permissão', async () => {
    mocks.requireModuleAccess.mockRejectedValue(new Error('Access denied: pode_biblioteca_operar required'));
    const response = await DELETE(new Request('http://localhost/api', { method: 'DELETE' }), { params: Promise.resolve({ id }) });
    expect(response.status).toBe(403);
    expect(mocks.createClient).not.toHaveBeenCalled();
  });

  it('registra falha se Storage preserva o arquivo', async () => {
    configure({ storageError: new Error('Storage indisponível') });
    const response = await DELETE(new Request('http://localhost/api', { method: 'DELETE' }), { params: Promise.resolve({ id }) });
    expect(response.status).toBe(503);
    expect(mocks.rpc).toHaveBeenNthCalledWith(2, 'biblioteca_finalizar_remocao_documento_digital', {
      p_auditoria_id: 'audit-1', p_resultado: 'falhou', p_registro_removido: false, p_objeto_removido: false,
    });
    expect(mocks.delete).not.toHaveBeenCalled();
  });

  it('registra arquivo removido e metadado mantido quando o delete no banco falha', async () => {
    configure({ deleteError: new Error('constraint') });
    const response = await DELETE(new Request('http://localhost/api', { method: 'DELETE' }), { params: Promise.resolve({ id }) });
    expect(response.status).toBe(503);
    expect(mocks.rpc).toHaveBeenNthCalledWith(2, 'biblioteca_finalizar_remocao_documento_digital', {
      p_auditoria_id: 'audit-1', p_resultado: 'falhou', p_registro_removido: false, p_objeto_removido: true,
    });
  });

  it('mantém evento pendente quando não consegue confirmar o resultado no Storage', async () => {
    configure({ listError: new Error('list indisponível') });
    const response = await DELETE(new Request('http://localhost/api', { method: 'DELETE' }), { params: Promise.resolve({ id }) });
    expect(response.status).toBe(202);
    expect(mocks.delete).not.toHaveBeenCalled();
    expect(mocks.rpc).toHaveBeenCalledTimes(1);
  });
});
