import { site } from '@/lib/site-data';
import { listPublicLibraryBooksForOaiPmh } from '@/lib/biblioteca/public-biblioteca';
import { respondOaiPmh } from '@/lib/biblioteca/oai-pmh';

export const dynamic = 'force-dynamic';

function xmlResponse(xml: string) {
  return new Response(xml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=60, s-maxage=60',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export async function GET(request: Request) {
  try {
    const books = await listPublicLibraryBooksForOaiPmh();
    return xmlResponse(respondOaiPmh(new URL(request.url).searchParams, request.url, books, site.email));
  } catch {
    return new Response('Serviço OAI-PMH temporariamente indisponível.', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }
}

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const params = new URLSearchParams();
    for (const [key, value] of formData.entries()) params.append(key, String(value));
    const books = await listPublicLibraryBooksForOaiPmh();
    return xmlResponse(respondOaiPmh(params, request.url, books, site.email));
  } catch {
    return new Response('Serviço OAI-PMH temporariamente indisponível.', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }
}
