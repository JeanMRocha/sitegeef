import type { PublicLibraryBook } from '@/lib/biblioteca/public-biblioteca';
import { getPublicBookCoverUrl } from '@/lib/biblioteca/public-cover';

export function serializeBookJsonLd(book: PublicLibraryBook) {
  const catalog = book.livro[0];
  const coverUrl = getPublicBookCoverUrl(book.capa_url);
  const data = {
    '@context': 'https://schema.org',
    '@type': 'Book',
    name: book.titulo,
    ...(book.autor ? { author: { '@type': 'Person', name: book.autor } } : {}),
    ...(book.editora ? { publisher: { '@type': 'Organization', name: book.editora } } : {}),
    ...(catalog?.isbn ? { isbn: catalog.isbn } : {}),
    ...(catalog?.idioma ? { inLanguage: catalog.idioma } : {}),
    ...(catalog?.edicao ? { bookEdition: catalog.edicao } : {}),
    ...(catalog?.ano_publicacao ? { datePublished: String(catalog.ano_publicacao) } : {}),
    ...(book.sinopse ? { description: book.sinopse } : {}),
    ...(coverUrl ? { image: coverUrl } : {}),
    ...(book.categoria ? { genre: book.categoria } : {}),
    ...(book.assuntos.length ? { keywords: book.assuntos.map((subject) => subject.nome) } : {}),
  };
  return JSON.stringify(data)
    .replaceAll('<', '\\u003c')
    .replaceAll('>', '\\u003e')
    .replaceAll('&', '\\u0026')
    .replaceAll('\u2028', '\\u2028')
    .replaceAll('\u2029', '\\u2029');
}

function escapeXml(value: unknown) {
  return String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;');
}

export function buildLibraryRssFeed(books: PublicLibraryBook[], origin: string) {
  const base = new URL('/', origin).origin;
  const catalogUrl = new URL('/biblioteca/livros', base).toString();
  const items = books.map((book) => {
    const url = new URL(`/biblioteca/livros/${encodeURIComponent(book.id)}`, base).toString();
    const categories = book.assuntos.map((subject) => `<category>${escapeXml(subject.nome)}</category>`).join('');
    const date = book.livro[0]?.atualizado_em;
    const parsedDate = date ? new Date(date) : null;
    const pubDate = parsedDate && !Number.isNaN(parsedDate.getTime()) ? `<pubDate>${parsedDate.toUTCString()}</pubDate>` : '';
    return `<item><title>${escapeXml(book.titulo)}</title><link>${escapeXml(url)}</link><guid isPermaLink="true">${escapeXml(url)}</guid>${book.autor ? `<author>${escapeXml(book.autor)}</author>` : ''}${book.sinopse ? `<description>${escapeXml(book.sinopse)}</description>` : ''}${categories}${pubDate}</item>`;
  }).join('');
  return `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Biblioteca GEEF — Novidades do acervo</title><link>${escapeXml(catalogUrl)}</link><description>Registros públicos do catálogo da Biblioteca GEEF.</description><language>pt-BR</language>${items}</channel></rss>`;
}
