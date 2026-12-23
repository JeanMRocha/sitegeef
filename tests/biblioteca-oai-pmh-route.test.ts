import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { getPublicLibraryOaiIdentifyMetadata, listPublicLibraryBooksForOaiPmh, listPublicLibraryOaiPmhPage } = vi.hoisted(() => ({
  getPublicLibraryOaiIdentifyMetadata: vi.fn(),
  listPublicLibraryBooksForOaiPmh: vi.fn(),
  listPublicLibraryOaiPmhPage: vi.fn(),
}));
vi.mock('@/lib/biblioteca/public-biblioteca', () => ({ getPublicLibraryOaiIdentifyMetadata, listPublicLibraryBooksForOaiPmh, listPublicLibraryOaiPmhPage }));

import { GET, POST } from '@/app/api/biblioteca/oai-pmh/route';

describe('rota OAI-PMH pública', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    listPublicLibraryOaiPmhPage.mockResolvedValue({ books: [], total: 0, offset: 0 });
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://geef.org.br');
    getPublicLibraryOaiIdentifyMetadata.mockResolvedValue({
      earliestDatestamp: '2026-12-23', sampleWorkId: '11111111-1111-4111-8111-111111111111',
    });
  });
  afterEach(() => vi.unstubAllEnvs());

  it('responde a Identify em XML sem autenticação', async () => {
    listPublicLibraryBooksForOaiPmh.mockResolvedValue([]);
    const response = await GET(new Request('https://geef.org.br/api/biblioteca/oai-pmh?verb=Identify'));
    const xml = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('application/xml');
    expect(xml).toContain('<repositoryName>Biblioteca GEEF</repositoryName>');
    expect(xml).toContain('<earliestDatestamp>2026-12-23</earliestDatestamp>');
    expect(xml).toContain('oai:geef.org.br:biblioteca:11111111-1111-4111-8111-111111111111');
    expect(getPublicLibraryOaiIdentifyMetadata).toHaveBeenCalledOnce();
    expect(listPublicLibraryBooksForOaiPmh).not.toHaveBeenCalled();
  });

  it('usa a origem institucional mesmo quando o cabeçalho Host vem de fora', async () => {
    listPublicLibraryBooksForOaiPmh.mockResolvedValue([]);
    const response = await GET(new Request('https://attacker.example/api/biblioteca/oai-pmh?verb=Identify'));
    const xml = await response.text();

    expect(response.status).toBe(200);
    expect(xml).toContain('<baseURL>https://geef.org.br/api/biblioteca/oai-pmh</baseURL>');
    expect(xml).not.toContain('attacker.example');
    expect(listPublicLibraryBooksForOaiPmh).not.toHaveBeenCalled();
  });

  it('recusa argumentos inválidos sem consultar metadados do repositório', async () => {
    const response = await GET(new Request('https://geef.org.br/api/biblioteca/oai-pmh?verb=Identify&unexpected=value'));

    expect(response.status).toBe(200);
    expect(await response.text()).toContain('code="badArgument"');
    expect(getPublicLibraryOaiIdentifyMetadata).not.toHaveBeenCalled();
    expect(listPublicLibraryBooksForOaiPmh).not.toHaveBeenCalled();
  });

  it('carrega ListRecords pela página do banco com filtros e cursor validados', async () => {
    const response = await GET(new Request('https://geef.org.br/api/biblioteca/oai-pmh?verb=ListRecords&metadataPrefix=oai_dc&from=2026-12-20&until=2026-12-23'));
    expect(response.status).toBe(200);
    expect(await response.text()).toContain('code="noRecordsMatch"');
    expect(listPublicLibraryOaiPmhPage).toHaveBeenCalledWith({
      offset: 0, from: '2026-12-20', until: '2026-12-23', set: null, verb: 'ListRecords',
    });
  });

  it('não consulta o banco para token inválido', async () => {
    const response = await GET(new Request('https://geef.org.br/api/biblioteca/oai-pmh?verb=ListRecords&resumptionToken=invalid'));
    expect(response.status).toBe(200);
    expect(await response.text()).toContain('code="badResumptionToken"');
    expect(listPublicLibraryBooksForOaiPmh).not.toHaveBeenCalled();
    expect(listPublicLibraryOaiPmhPage).not.toHaveBeenCalled();
  });

  it('não atende em produção quando falta a origem HTTPS configurada', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', '');
    const response = await GET(new Request('https://attacker.example/api/biblioteca/oai-pmh?verb=Identify'));

    expect(response.status).toBe(503);
    expect(listPublicLibraryBooksForOaiPmh).not.toHaveBeenCalled();
    expect(getPublicLibraryOaiIdentifyMetadata).not.toHaveBeenCalled();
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
    expect(listPublicLibraryBooksForOaiPmh).not.toHaveBeenCalled();
  });

  it('recusa multipart e outros tipos antes de consultar o catálogo', async () => {
    const response = await POST(new Request('https://geef.org.br/api/biblioteca/oai-pmh', {
      method: 'POST',
      headers: { 'content-type': 'multipart/form-data; boundary=qa' },
      body: 'verb=Identify',
    }));

    expect(response.status).toBe(415);
    expect(listPublicLibraryBooksForOaiPmh).not.toHaveBeenCalled();
  });

  it('recusa corpo acima de 8 KiB antes de consultar o catálogo', async () => {
    const response = await POST(new Request('https://geef.org.br/api/biblioteca/oai-pmh', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: `verb=Identify&padding=${'x'.repeat(8_192)}`,
    }));

    expect(response.status).toBe(413);
    expect(listPublicLibraryBooksForOaiPmh).not.toHaveBeenCalled();
  });

  it('recusa GET com URL acima de 8 KiB antes de consultar o catálogo', async () => {
    const response = await GET(new Request(`https://geef.org.br/api/biblioteca/oai-pmh?verb=Identify&padding=${'x'.repeat(8_192)}`));

    expect(response.status).toBe(414);
    expect(listPublicLibraryBooksForOaiPmh).not.toHaveBeenCalled();
  });

  it('recusa POST com URL acima de 8 KiB antes de ler o corpo', async () => {
    const response = await POST(new Request(`https://geef.org.br/api/biblioteca/oai-pmh?padding=${'x'.repeat(8_192)}`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: 'verb=Identify',
    }));

    expect(response.status).toBe(414);
    expect(listPublicLibraryBooksForOaiPmh).not.toHaveBeenCalled();
  });

  it('retorna 503 sem transformar falha de catálogo em lista vazia', async () => {
    listPublicLibraryOaiPmhPage.mockRejectedValue(new Error('database unavailable'));
    const response = await GET(new Request('https://geef.org.br/api/biblioteca/oai-pmh?verb=ListRecords&metadataPrefix=oai_dc'));

    expect(response.status).toBe(503);
  });

  it('recusa uma resposta OAI-PMH maior que 5 MB', async () => {
    listPublicLibraryOaiPmhPage.mockResolvedValue({ books: [{
      id: '11111111-1111-4111-8111-111111111111', titulo: 'Obra QA', autor: null, editora: null,
      categoria: null, sinopse: 'x'.repeat(5_000_001), capa_url: null, publico: null,
      livro: [{ isbn: null, idioma: null, serie: null, edicao: null, ano_publicacao: null, descricao_fisica: null, local_publicacao: null, classificacao: null, numero_chamada: null }],
      exemplares: [], documentos_digitais: [], assuntos: [], marcadores: [], campos_personalizados: [],
    }], total: 1, offset: 0 });
    const response = await GET(new Request('https://geef.org.br/api/biblioteca/oai-pmh?verb=ListRecords&metadataPrefix=oai_dc'));

    expect(response.status).toBe(413);
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
  });

  it('carrega somente o UUID pedido por GetRecord', async () => {
    const id = '11111111-1111-4111-8111-111111111111';
    listPublicLibraryBooksForOaiPmh.mockResolvedValue([]);
    const response = await GET(new Request(`https://geef.org.br/api/biblioteca/oai-pmh?verb=GetRecord&metadataPrefix=oai_dc&identifier=oai%3Ageef.org.br%3Abiblioteca%3A${id}`));

    expect(response.status).toBe(200);
    expect(await response.text()).toContain('code="idDoesNotExist"');
    expect(listPublicLibraryBooksForOaiPmh).toHaveBeenCalledWith(id);
  });

  it('não consulta o catálogo por um identificador de outro host', async () => {
    const id = '11111111-1111-4111-8111-111111111111';
    const response = await GET(new Request(`https://geef.org.br/api/biblioteca/oai-pmh?verb=GetRecord&metadataPrefix=oai_dc&identifier=oai%3Aattacker.example%3Abiblioteca%3A${id}`));

    expect(response.status).toBe(200);
    expect(await response.text()).toContain('code="idDoesNotExist"');
    expect(listPublicLibraryBooksForOaiPmh).not.toHaveBeenCalled();
  });
});
