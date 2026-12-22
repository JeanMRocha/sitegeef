import { beforeEach, describe, expect, it, vi } from 'vitest';

const { listPublicLibraryBooksForOaiPmh } = vi.hoisted(() => ({ listPublicLibraryBooksForOaiPmh: vi.fn() }));
vi.mock('@/lib/biblioteca/public-biblioteca', () => ({ listPublicLibraryBooksForOaiPmh }));

import { GET, POST } from '@/app/api/biblioteca/oai-pmh/route';

describe('rota OAI-PMH pública', () => {
  beforeEach(() => vi.resetAllMocks());

  it('responde a Identify em XML sem autenticação', async () => {
    listPublicLibraryBooksForOaiPmh.mockResolvedValue([]);
    const response = await GET(new Request('https://geef.org.br/api/biblioteca/oai-pmh?verb=Identify'));
    const xml = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('application/xml');
    expect(xml).toContain('<repositoryName>Biblioteca GEEF</repositoryName>');
  });

  it('aceita requisição POST codificada como formulário', async () => {
    listPublicLibraryBooksForOaiPmh.mockResolvedValue([]);
    const response = await POST(new Request('https://geef.org.br/api/biblioteca/oai-pmh', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: 'verb=ListSets',
    }));

    expect(response.status).toBe(200);
    expect(await response.text()).toContain('<setSpec>biblioteca-publica</setSpec>');
  });

  it('retorna 503 sem transformar falha de catálogo em lista vazia', async () => {
    listPublicLibraryBooksForOaiPmh.mockRejectedValue(new Error('database unavailable'));
    const response = await GET(new Request('https://geef.org.br/api/biblioteca/oai-pmh?verb=ListRecords&metadataPrefix=oai_dc'));

    expect(response.status).toBe(503);
  });
});
