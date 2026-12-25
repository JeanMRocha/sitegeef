import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  checkModuleAccess: vi.fn(),
  createServiceRoleClient: vi.fn(),
  maybeSingle: vi.fn(),
  list: vi.fn(),
  download: vi.fn(),
}));

vi.mock('@/lib/auth/permissions', () => ({ checkModuleAccess: mocks.checkModuleAccess }));
vi.mock('@/lib/supabase/service-role', () => ({ createServiceRoleClient: mocks.createServiceRoleClient }));

import { POST } from '@/app/api/admin/biblioteca/acervo-digital/[id]/verificar-integridade/route';

const documentId = '11111111-1111-4111-8111-111111111111';
const bytes = new TextEncoder().encode('%PDF-1.7 conteúdo de QA');
const changedBytes = new TextEncoder().encode('conteúdo alterado');
const sha256 = createHash('sha256').update(bytes).digest('hex');

function setDocument(overrides: Record<string, unknown> = {}) {
  const query = {
    select: vi.fn(() => query),
    eq: vi.fn(() => query),
    maybeSingle: mocks.maybeSingle,
  };
  mocks.createServiceRoleClient.mockReturnValue({
    from: vi.fn(() => query),
    storage: { from: vi.fn(() => ({ list: mocks.list, download: mocks.download })) },
  });
  mocks.maybeSingle.mockResolvedValue({
    data: { storage_path: 'obra/arquivo.pdf', tamanho_bytes: bytes.length, sha256_hex: sha256, ...overrides },
    error: null,
  });
}

describe('verificação criptográfica de anexos digitais', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.checkModuleAccess.mockResolvedValue(true);
    setDocument();
    mocks.list.mockResolvedValue({ data: [{ name: 'arquivo.pdf', metadata: { size: bytes.length } }], error: null });
    mocks.download.mockResolvedValue({ data: new Blob([bytes]), error: null });
  });

  it('confere conteúdo sem retornar bytes do arquivo', async () => {
    const response = await POST(new Request('http://localhost/api', { method: 'POST' }), { params: Promise.resolve({ id: documentId }) });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      hashMatches: true,
      sizeMatches: true,
      storageMetadataMatches: true,
      expectedSha256: sha256,
      actualSha256: sha256,
      sizeBytes: bytes.length,
    });
    expect(response.headers.get('cache-control')).toContain('no-store');
  });

  it('nega consulta a perfis sem permissão da Biblioteca', async () => {
    mocks.checkModuleAccess.mockResolvedValue(false);
    const response = await POST(new Request('http://localhost/api', { method: 'POST' }), { params: Promise.resolve({ id: documentId }) });

    expect(response.status).toBe(403);
    expect(mocks.maybeSingle).not.toHaveBeenCalled();
    expect(mocks.checkModuleAccess).toHaveBeenCalledWith('pode_biblioteca_consultar', ['bibliotecario']);
    expect(mocks.checkModuleAccess).toHaveBeenCalledWith('pode_biblioteca_operar', ['bibliotecario']);
  });

  it('detecta hash divergente sem retornar o conteúdo', async () => {
    mocks.download.mockResolvedValue({ data: new Blob([changedBytes]), error: null });
    mocks.list.mockResolvedValue({ data: [{ name: 'arquivo.pdf', metadata: { size: changedBytes.length } }], error: null });
    const response = await POST(new Request('http://localhost/api', { method: 'POST' }), { params: Promise.resolve({ id: documentId }) });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ hashMatches: false, sizeMatches: false });
  });

  it('recusa objetos acima do limite antes do download', async () => {
    mocks.list.mockResolvedValue({ data: [{ name: 'arquivo.pdf', metadata: { size: 50 * 1024 * 1024 + 1 } }], error: null });
    const response = await POST(new Request('http://localhost/api', { method: 'POST' }), { params: Promise.resolve({ id: documentId }) });

    expect(response.status).toBe(422);
    expect(mocks.download).not.toHaveBeenCalled();
  });

  it('rejeita ID inválido sem consultar Storage', async () => {
    const response = await POST(new Request('http://localhost/api', { method: 'POST' }), { params: Promise.resolve({ id: 'invalid' }) });
    expect(response.status).toBe(404);
    expect(mocks.list).not.toHaveBeenCalled();
  });
});
