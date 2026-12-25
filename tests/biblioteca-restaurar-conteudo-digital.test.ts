import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  requireModuleAccess: vi.fn(),
  createServiceRoleClient: vi.fn(),
  documentSingle: vi.fn(),
  auditSingle: vi.fn(),
  list: vi.fn(),
  download: vi.fn(),
  upload: vi.fn(),
  remove: vi.fn(),
  documentUpdate: vi.fn(),
  auditUpdate: vi.fn(),
  auditInsert: vi.fn(),
}));

vi.mock('@/lib/auth/permissions', () => ({ requireModuleAccess: mocks.requireModuleAccess }));
vi.mock('@/lib/supabase/service-role', () => ({ createServiceRoleClient: mocks.createServiceRoleClient }));

import { POST } from '@/app/api/admin/biblioteca/acervo-digital/[id]/restaurar-conteudo/route';

const documentId = '11111111-1111-4111-8111-111111111111';
const source = new TextEncoder().encode('%PDF-1.7 conteúdo original QA');
const sha256 = createHash('sha256').update(source).digest('hex');

function makeUpload(bytes: Uint8Array = source) {
  const form = new FormData();
  form.set('arquivo', new File([bytes], 'original.pdf', { type: 'application/pdf' }));
  return new Request('http://localhost/api', { method: 'POST', body: form });
}

function configure(overrides: { current?: Uint8Array | null; update?: { data: unknown; error: unknown }; uploadError?: unknown } = {}) {
  const documentQuery = {
    select: vi.fn(() => documentQuery),
    eq: vi.fn(() => documentQuery),
    maybeSingle: mocks.documentSingle,
    update: vi.fn(() => documentQuery),
  };
  const auditQuery = {
    insert: mocks.auditInsert,
    update: vi.fn(() => auditQuery),
    eq: vi.fn(() => auditQuery),
    select: vi.fn(() => auditQuery),
    single: mocks.auditSingle,
  };
  mocks.documentSingle.mockResolvedValue({ data: {
    id: documentId, livro_id: 'obra-1', nome_arquivo: 'original.pdf', storage_path: 'obra-1/antigo.pdf',
    content_type: 'application/pdf', tamanho_bytes: source.length, sha256_hex: sha256,
  }, error: null });
  mocks.auditSingle.mockResolvedValue({ data: { id: 'audit-1' }, error: null });
  mocks.auditInsert.mockReturnValue(auditQuery);
  mocks.documentUpdate.mockResolvedValue(overrides.update ?? { data: { id: documentId }, error: null });
  mocks.auditUpdate.mockResolvedValue({ error: null });
  mocks.list.mockResolvedValue({ data: overrides.current ? [{ name: 'antigo.pdf', metadata: { size: overrides.current.length } }] : [], error: null });
  mocks.download.mockResolvedValue({ data: overrides.current ? new Blob([overrides.current]) : null, error: null });
  mocks.upload.mockResolvedValue({ error: overrides.uploadError ?? null });
  mocks.remove.mockResolvedValue({ error: null });
  documentQuery.update.mockReturnValue({
    eq: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
    maybeSingle: mocks.documentUpdate,
  });
  auditQuery.update.mockReturnValue({ eq: mocks.auditUpdate });
  mocks.createServiceRoleClient.mockReturnValue({
    from: vi.fn((table: string) => table === 'biblioteca_acervo_digital' ? documentQuery : auditQuery),
    storage: { from: vi.fn(() => ({ list: mocks.list, download: mocks.download, upload: mocks.upload, remove: mocks.remove })) },
  });
}

describe('restauração verificada do acervo digital', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireModuleAccess.mockResolvedValue({ id: 'operator-1' });
    configure();
  });

  it('armazena em novo caminho e audita a restauração após validar o SHA-256', async () => {
    const response = await POST(makeUpload(), { params: Promise.resolve({ id: documentId }) });
    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toEqual({ restored: true, audit: 'concluido' });
    expect(mocks.upload).toHaveBeenCalledWith(expect.stringMatching(/^obra-1\/[0-9a-f-]+\.pdf$/), source, expect.objectContaining({ upsert: false, contentType: 'application/pdf' }));
    expect(mocks.auditInsert).toHaveBeenCalledWith(expect.objectContaining({
      documento_id: documentId, registrado_por: 'operator-1', tipo_evento: 'conteudo_restaurado', resultado: 'em_andamento',
      valores_novos: expect.objectContaining({ sha256_hex: sha256, tamanho_bytes: source.length }),
    }));
    expect(mocks.remove).not.toHaveBeenCalled();
  });

  it('recusa bytes que não correspondem ao hash cadastrado', async () => {
    const response = await POST(makeUpload(new TextEncoder().encode('%PDF-1.7 outro arquivo')), { params: Promise.resolve({ id: documentId }) });
    expect(response.status).toBe(422);
    expect(mocks.upload).not.toHaveBeenCalled();
    expect(mocks.auditInsert).not.toHaveBeenCalled();
  });

  it('recusa perfil sem permissão operacional antes de ler o arquivo', async () => {
    mocks.requireModuleAccess.mockRejectedValue(new Error('Access denied: pode_biblioteca_operar required'));
    const response = await POST(makeUpload(), { params: Promise.resolve({ id: documentId }) });
    expect(response.status).toBe(403);
    expect(mocks.createServiceRoleClient).not.toHaveBeenCalled();
  });

  it('não duplica a restauração quando o objeto atual já corresponde ao hash', async () => {
    configure({ current: source });
    const response = await POST(makeUpload(), { params: Promise.resolve({ id: documentId }) });
    expect(response.status).toBe(409);
    expect(mocks.upload).not.toHaveBeenCalled();
    expect(mocks.auditInsert).not.toHaveBeenCalled();
  });

  it('marca falha auditável quando o upload do objeto validado falha', async () => {
    configure({ uploadError: new Error('storage indisponível') });
    const response = await POST(makeUpload(), { params: Promise.resolve({ id: documentId }) });
    expect(response.status).toBe(503);
    expect(mocks.auditUpdate).toHaveBeenCalledWith('id', 'audit-1');
    expect(mocks.remove).not.toHaveBeenCalled();
  });

  it('rejeita UUID inválido sem consultar o cadastro', async () => {
    const response = await POST(makeUpload(), { params: Promise.resolve({ id: 'invalido' }) });
    expect(response.status).toBe(404);
    expect(mocks.documentSingle).not.toHaveBeenCalled();
  });
});
