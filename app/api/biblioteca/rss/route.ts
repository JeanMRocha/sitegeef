import { listPublicLibraryBooksForRss } from '@/lib/biblioteca/public-biblioteca';
import { buildLibraryRssFeed } from '@/lib/biblioteca/public-metadata';
import { getPublicSiteOrigin } from '@/lib/security';

export const dynamic = 'force-dynamic';
const MAX_RESPONSE_BYTES = 2_000_000;

export async function GET(_request: Request) {
  try {
    const origin = getPublicSiteOrigin();
    const books = await listPublicLibraryBooksForRss();
    const feed = buildLibraryRssFeed(books, origin);
    if (Buffer.byteLength(feed, 'utf8') > MAX_RESPONSE_BYTES) {
      return new Response('O feed da Biblioteca excedeu o limite de 2 MB.', {
        status: 413,
        headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
      });
    }
    return new Response(feed, {
      headers: {
        'Content-Type': 'application/rss+xml; charset=utf-8',
        'Cache-Control': 'public, max-age=60, s-maxage=60',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return new Response('Feed da Biblioteca temporariamente indisponível.', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }
}
