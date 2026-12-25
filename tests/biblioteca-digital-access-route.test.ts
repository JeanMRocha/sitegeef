import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  requireModuleAccess: vi.fn(),
  createClient: vi.fn(),
  createServiceRoleClient: vi.fn(),
  maybeSingle: vi.fn(),
  createSignedUrl: vi.fn(),
  rateLimit: vi.fn(),
  memberAccess: vi.fn(),
}));

vi.mock('@/lib/auth/permissions', () => ({ requireModuleAccess: mocks.requireModuleAccess }));
vi.mock('@/lib/supabase/server', () => ({ createClient: mocks.createClient }));
vi.mock('@/lib/supabase/service-role', () => ({ createServiceRoleClient: mocks.createServiceRoleClient }));

import { GET } from '@/app/api/biblioteca/documentos/[id]/route';

const documentId = 'a0a10000-0000-4000-8000-000000000003';

function setDocument(document: { storage_path: string; nome_arquivo: string; visibilidade: string; publicado: boolean; ativo: boolean }) {
  const query = {
    select: vi.fn(() => query),
    eq: vi.fn(() => query),
    maybeSingle: mocks.maybeSingle,
  };
  mocks.createServiceRoleClient.mockReturnValue({
    rpc: mocks.rateLimit,
    from: vi.fn(() => query),
    storage: { from: vi.fn(() => ({ createSignedUrl: mocks.createSignedUrl })) },
  });
  mocks.maybeSingle.mockResolvedValue({ data: document, error: null });
}

describe('download de anexos digitais da Biblioteca', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireModuleAccess.mockRejectedValue(new Error('Access denied'));
    mocks.createClient.mockResolvedValue({ rpc: mocks.memberAccess });
    mocks.rateLimit.mockResolvedValue({ data: [{ permitido: true, retry_after_segundos: 0 }], error: null });
    mocks.memberAccess.mockResolvedValue({ data: false, error: null });
    mocks.createSignedUrl.mockResolvedValue({ data: { signedUrl: 'https://storage.example/signed.pdf' }, error: null });
    setDocument({ storage_path: 'book/file.pdf', nome_arquivo: 'arquivo.pdf', visibilidade: 'publico', publicado: true, ativo: true });
  });

  it('emite URL temporária para documento público publicado', async () => {
    const response = await GET(new Request('http://localhost/api/biblioteca/documentos/test'), { params: Promise.resolve({ id: documentId }) });

    expect(response.status).toBe(302);
    expect(response.headers.get('location')).toBe('https://storage.example/signed.pdf');
    expect(response.headers.get('cache-control')).toContain('no-store');
    expect(mocks.requireModuleAccess).not.toHaveBeenCalled();
  });

  it('recusa UUID estruturalmente inválido antes de consumir a cota', async () => {
    const response = await GET(new Request('http://localhost/api/biblioteca/documentos/test'), {
      params: Promise.resolve({ id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa----' }),
    });

    expect(response.status).toBe(404);
    expect(response.headers.get('cache-control')).toContain('no-store');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(mocks.createServiceRoleClient).not.toHaveBeenCalled();
    expect(mocks.rateLimit).not.toHaveBeenCalled();
    expect(mocks.maybeSingle).not.toHaveBeenCalled();
  });

  it('autoriza associado somente quando a política do banco confirma tipo e vigência', async () => {
    setDocument({ storage_path: 'book/member.pdf', nome_arquivo: 'associados.pdf', visibilidade: 'associados', publicado: true, ativo: true });
    mocks.memberAccess.mockResolvedValue({ data: true, error: null });

    const response = await GET(new Request('http://localhost/api/biblioteca/documentos/test'), { params: Promise.resolve({ id: documentId }) });

    expect(response.status).toBe(302);
    expect(mocks.memberAccess).toHaveBeenCalledWith('biblioteca_pode_acessar_anexo_associado', { p_documento_id: documentId });
  });

  it('nega não associado, documento interno e anexo associado não publicado', async () => {
    setDocument({ storage_path: 'book/member.pdf', nome_arquivo: 'associados.pdf', visibilidade: 'associados', publicado: true, ativo: true });
    const deniedMember = await GET(new Request('http://localhost/api/biblioteca/documentos/test'), { params: Promise.resolve({ id: documentId }) });
    expect(deniedMember.status).toBe(403);

    setDocument({ storage_path: 'book/internal.pdf', nome_arquivo: 'interno.pdf', visibilidade: 'interno', publicado: true, ativo: true });
    const deniedInternal = await GET(new Request('http://localhost/api/biblioteca/documentos/test'), { params: Promise.resolve({ id: documentId }) });
    expect(deniedInternal.status).toBe(403);

    setDocument({ storage_path: 'book/private.pdf', nome_arquivo: 'privado.pdf', visibilidade: 'associados', publicado: false, ativo: true });
    const deniedUnpublished = await GET(new Request('http://localhost/api/biblioteca/documentos/test'), { params: Promise.resolve({ id: documentId }) });
    expect(deniedUnpublished.status).toBe(403);
    expect(mocks.memberAccess).toHaveBeenCalledTimes(1);
  });

  it('limita a emissão de links assinados a vinte por minuto por cliente', async () => {
    mocks.rateLimit.mockImplementation(async (_name, args) => {
      const requestCount = mocks.rateLimit.mock.calls.filter(([, callArgs]) => callArgs.p_chave_cliente_hash === args.p_chave_cliente_hash).length;
      return { data: [{ permitido: requestCount <= 20, retry_after_segundos: 37 }], error: null };
    });
    const responses = [];
    for (let requestNumber = 0; requestNumber < 21; requestNumber += 1) {
      responses.push(await GET(new Request('http://localhost/api/biblioteca/documentos/test', {
        headers: { 'x-forwarded-for': '203.0.113.250' },
      }), { params: Promise.resolve({ id: documentId }) }));
    }

    expect(responses.slice(0, 20).every((response) => response.status === 302)).toBe(true);
    expect(responses[20].status).toBe(429);
    expect(Number(responses[20].headers.get('retry-after'))).toBeGreaterThan(0);
    expect(responses[20].headers.get('cache-control')).toContain('no-store');
    expect(mocks.createSignedUrl).toHaveBeenCalledTimes(20);
    const submittedHash = mocks.rateLimit.mock.calls[0][1].p_chave_cliente_hash;
    expect(submittedHash).toMatch(/^[a-f0-9]{64}$/);
    expect(submittedHash).not.toContain('203.0.113.250');
  });

  it('falha fechada e não cria URL quando o limitador distribuído está indisponível', async () => {
    mocks.rateLimit.mockResolvedValue({ data: null, error: new Error('database unavailable') });

    const response = await GET(new Request('http://localhost/api/biblioteca/documentos/test'), { params: Promise.resolve({ id: documentId }) });

    expect(response.status).toBe(503);
    expect(response.headers.get('cache-control')).toContain('no-store');
    expect(mocks.maybeSingle).not.toHaveBeenCalled();
    expect(mocks.createSignedUrl).not.toHaveBeenCalled();
  });
});
