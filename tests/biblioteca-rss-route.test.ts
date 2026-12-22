import { beforeEach, describe, expect, it, vi } from 'vitest';

const { listPublicLibraryBooksForRss } = vi.hoisted(() => ({ listPublicLibraryBooksForRss: vi.fn() }));
vi.mock('@/lib/biblioteca/public-biblioteca', () => ({ listPublicLibraryBooksForRss }));

import { GET } from '@/app/api/biblioteca/rss/route';

describe('feed RSS público da Biblioteca', () => {
  beforeEach(() => vi.resetAllMocks());

  it('consulta a lista de obras visíveis no OPAC', async () => {
    listPublicLibraryBooksForRss.mockResolvedValue([]);
    const response = await GET(new Request('https://geef.org.br/api/biblioteca/rss'));

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('application/rss+xml');
    expect(listPublicLibraryBooksForRss).toHaveBeenCalledOnce();
  });

  it('retorna 503 quando o catálogo público não pode ser carregado', async () => {
    listPublicLibraryBooksForRss.mockRejectedValue(new Error('database unavailable'));
    const response = await GET(new Request('https://geef.org.br/api/biblioteca/rss'));

    expect(response.status).toBe(503);
  });
});
