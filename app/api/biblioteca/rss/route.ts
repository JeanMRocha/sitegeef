import { listPublicLibraryBooksForRss } from '@/lib/biblioteca/public-biblioteca';
import { buildLibraryRssFeed } from '@/lib/biblioteca/public-metadata';

export const dynamic = 'force-dynamic';
const MAX_RESPONSE_BYTES = 2_000_000;

function publicOrigin(requestUrl: string) {
  const configuredOrigin = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configuredOrigin) {
    try {
      return new URL(configuredOrigin).origin;
    } catch {
      // Fall back to the incoming request origin when no valid site URL is configured.
    }
  }
  return new URL(requestUrl).origin;
}

export async function GET(request: Request) {
  try {
    const books = await listPublicLibraryBooksForRss();
    const feed = buildLibraryRssFeed(books, publicOrigin(request.url));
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
