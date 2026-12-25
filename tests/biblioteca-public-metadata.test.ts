import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PublicLibraryBook } from '@/lib/biblioteca/public-biblioteca';
import { buildLibraryRssFeed, serializeBookJsonLd } from '@/lib/biblioteca/public-metadata';
import { getPublicBookCoverUrl } from '@/lib/biblioteca/public-cover';
import nextConfig from '../next.config';

const book: PublicLibraryBook = {
  id: '11111111-1111-4111-8111-111111111111',
  titulo: 'Livro <QA> & segurança',
  autor: 'Autora QA',
  editora: 'Editora QA',
  categoria: 'Estudo',
  sinopse: 'Resumo com <marcação> & conteúdo.',
  capa_url: null,
  publico: null,
  livro: [{ isbn: '9780000000001', idioma: 'pt-BR', serie: null, edicao: '2ª', ano_publicacao: 2024, descricao_fisica: null, local_publicacao: null, classificacao: null, numero_chamada: null, atualizado_em: '2026-12-20T10:00:00.000Z' }],
  exemplares: [],
  documentos_digitais: [{ id: 'doc-private', titulo: 'Documento interno', nome_arquivo: 'interno.pdf' }],
  assuntos: [{ id: 'subject-1', nome: 'Espiritismo & estudo', principal: true }],
  marcadores: [],
  campos_personalizados: [],
};

afterEach(() => vi.unstubAllEnvs());

describe('metadados públicos do catálogo', () => {
  it('serializa Schema.org Book sem permitir fechamento do script', () => {
    const json = serializeBookJsonLd(book);
    const data = JSON.parse(json);
    expect(json).not.toContain('</script>');
    expect(data).toMatchObject({
      '@context': 'https://schema.org',
      '@type': 'Book',
      name: 'Livro <QA> & segurança',
      isbn: '9780000000001',
      author: { name: 'Autora QA' },
      keywords: ['Espiritismo & estudo'],
    });
    expect(json).not.toContain('Documento interno');
  });

  it('gera RSS 2.0 com XML escapado e links absolutos do catálogo público', () => {
    const feed = buildLibraryRssFeed([book], 'https://geef.example');
    expect(feed).toContain('<rss version="2.0">');
    expect(feed).toContain('<title>Livro &lt;QA&gt; &amp; segurança</title>');
    expect(feed).toContain('https://geef.example/biblioteca/livros/11111111-1111-4111-8111-111111111111');
    expect(feed).toContain('<category>Espiritismo &amp; estudo</category>');
    expect(feed).not.toContain('Documento interno');
  });

  it('limita o RSS a 50 itens e limita os campos expansíveis por item', () => {
    const expandedBook = { ...book, titulo: 'T'.repeat(1000), sinopse: 'D'.repeat(3000) };
    const feed = buildLibraryRssFeed(Array.from({ length: 60 }, () => expandedBook), 'https://geef.example');

    expect(feed.match(/<item>/g)).toHaveLength(50);
    expect(feed).toContain(`<title>${'T'.repeat(500)}</title>`);
    expect(feed).not.toContain('T'.repeat(501));
    expect(feed).toContain(`<description>${'D'.repeat(2000)}</description>`);
    expect(feed).not.toContain('D'.repeat(2001));
  });

  it('permite somente origens públicas conhecidas para capas', () => {
    expect(getPublicBookCoverUrl('/brand/capa.png')).toBe('/brand/capa.png');
    expect(getPublicBookCoverUrl('https://covers.openlibrary.org/b/isbn/9780000000001-M.jpg')).toContain('covers.openlibrary.org');
    expect(getPublicBookCoverUrl('http://covers.openlibrary.org/b/id/1-M.jpg')).toBeNull();
    expect(getPublicBookCoverUrl('https://127.0.0.1/capa.jpg')).toBeNull();
    expect(getPublicBookCoverUrl('https://not-allowlisted.example/capa.jpg')).toBeNull();
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://project.supabase.co');
    expect(getPublicBookCoverUrl('https://project.supabase.co/storage/v1/object/public/covers/book.jpg')).toContain('/storage/v1/object/public/');
    expect(getPublicBookCoverUrl('https://project.supabase.co/storage/v1/object/sign/covers/book.jpg')).toBeNull();
  });

  it('habilita otimização somente para fontes públicas allowlisted de capas', () => {
    const patterns = nextConfig.images?.remotePatterns ?? [];
    for (const hostname of ['books.google.com', 'books.googleusercontent.com', 'covers.openlibrary.org']) {
      expect(patterns).toContainEqual(expect.objectContaining({ protocol: 'https', hostname, pathname: '/**' }));
    }
    expect(patterns.some((pattern) => 'hostname' in pattern && pattern.hostname === '*')).toBe(false);
  });
});
