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
  const items = books.slice(0, 50).map((book) => {
    const url = new URL(`/biblioteca/livros/${encodeURIComponent(book.id)}`, base).toString();
    const categories = book.assuntos.slice(0, 20).map((subject) => `<category>${escapeXml(subject.nome.slice(0, 200))}</category>`).join('');
    const date = book.livro[0]?.atualizado_em;
    const parsedDate = date ? new Date(date) : null;
    const pubDate = parsedDate && !Number.isNaN(parsedDate.getTime()) ? `<pubDate>${parsedDate.toUTCString()}</pubDate>` : '';
    const title = book.titulo.slice(0, 500);
    const author = book.autor?.slice(0, 200);
    const description = book.sinopse?.slice(0, 2_000);
    return `<item><title>${escapeXml(title)}</title><link>${escapeXml(url)}</link><guid isPermaLink="true">${escapeXml(url)}</guid>${author ? `<author>${escapeXml(author)}</author>` : ''}${description ? `<description>${escapeXml(description)}</description>` : ''}${categories}${pubDate}</item>`;
  }).join('');
  return `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Biblioteca GEEF — Novidades do acervo</title><link>${escapeXml(catalogUrl)}</link><description>Registros públicos do catálogo da Biblioteca GEEF.</description><language>pt-BR</language>${items}</channel></rss>`;
}
