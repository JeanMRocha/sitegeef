import { listPublicLibraryBooksForOaiPmh } from '@/lib/biblioteca/public-biblioteca';
import { buildLibraryRssFeed } from '@/lib/biblioteca/public-metadata';

export const dynamic = 'force-dynamic';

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
    const books = await listPublicLibraryBooksForOaiPmh();
    return new Response(buildLibraryRssFeed(books, publicOrigin(request.url)), {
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
