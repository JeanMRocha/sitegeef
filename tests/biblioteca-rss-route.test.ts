import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { listPublicLibraryBooksForRss } = vi.hoisted(() => ({ listPublicLibraryBooksForRss: vi.fn() }));
vi.mock('@/lib/biblioteca/public-biblioteca', () => ({ listPublicLibraryBooksForRss }));

import { GET } from '@/app/api/biblioteca/rss/route';

describe('feed RSS público da Biblioteca', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://www.geef.com.br');
  });
  afterEach(() => vi.unstubAllEnvs());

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

  it('mantém links na origem institucional diante de Host enviado pelo cliente', async () => {
    listPublicLibraryBooksForRss.mockResolvedValue([]);
    const response = await GET(new Request('https://attacker.example/api/biblioteca/rss'));
    const feed = await response.text();

    expect(response.status).toBe(200);
    expect(feed).toContain('<link>https://www.geef.com.br/biblioteca/livros</link>');
    expect(feed).not.toContain('attacker.example');
  });

  it('falha sem emitir feed com Host não confiável se faltar a origem em produção', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', '');
    const response = await GET(new Request('https://attacker.example/api/biblioteca/rss'));

    expect(response.status).toBe(503);
    expect(listPublicLibraryBooksForRss).not.toHaveBeenCalled();
  });

  it('usa localhost fixo em desenvolvimento sem derivar a origem do Host', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', '');
    listPublicLibraryBooksForRss.mockResolvedValue([]);
    const response = await GET(new Request('http://attacker.example/api/biblioteca/rss'));
    const feed = await response.text();

    expect(response.status).toBe(200);
    expect(feed).toContain('<link>http://localhost:3500/biblioteca/livros</link>');
    expect(feed).not.toContain('attacker.example');
  });
});
