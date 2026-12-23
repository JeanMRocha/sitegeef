import { site } from '@/lib/site-data';
import { listPublicLibraryBooksForOaiPmh } from '@/lib/biblioteca/public-biblioteca';
import { respondOaiPmh } from '@/lib/biblioteca/oai-pmh';

export const dynamic = 'force-dynamic';
const MAX_POST_BODY_BYTES = 8_192;
const MAX_REQUEST_URL_BYTES = 8_192;

function requestUrlTooLarge(request: Request) {
  return new TextEncoder().encode(request.url).byteLength > MAX_REQUEST_URL_BYTES;
}

function requestUrlTooLargeResponse() {
  return new Response('A URL da requisição OAI-PMH excedeu o limite de tamanho.', {
    status: 414,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  });
}

function xmlResponse(xml: string) {
  return new Response(xml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=60, s-maxage=60',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

async function readPostParams(request: Request): Promise<URLSearchParams | Response> {
  const contentType = request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase();
  if (contentType !== 'application/x-www-form-urlencoded') {
    return new Response('O OAI-PMH aceita POST somente como application/x-www-form-urlencoded.', {
      status: 415,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
    });
  }
  const contentLength = Number(request.headers.get('content-length'));
  if (Number.isFinite(contentLength) && contentLength > MAX_POST_BODY_BYTES) {
    return new Response('A requisição OAI-PMH excedeu o limite de tamanho.', {
      status: 413,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
    });
  }

  if (!request.body) return new URLSearchParams();
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_POST_BODY_BYTES) {
        await reader.cancel();
        return new Response('A requisição OAI-PMH excedeu o limite de tamanho.', {
          status: 413,
          headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
        });
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return new URLSearchParams(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    return new Response('O corpo da requisição OAI-PMH não contém formulário UTF-8 válido.', {
      status: 400,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
    });
  } finally {
    reader.releaseLock();
  }
}

export async function GET(request: Request) {
  if (requestUrlTooLarge(request)) return requestUrlTooLargeResponse();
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
  if (requestUrlTooLarge(request)) return requestUrlTooLargeResponse();
  const parsed = await readPostParams(request);
  if (parsed instanceof Response) return parsed;
  try {
    const books = await listPublicLibraryBooksForOaiPmh();
    return xmlResponse(respondOaiPmh(parsed, request.url, books, site.email));
  } catch {
    return new Response('Serviço OAI-PMH temporariamente indisponível.', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }
}
