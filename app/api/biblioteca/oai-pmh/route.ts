import { site } from '@/lib/site-data';
import { getPublicSiteOrigin } from '@/lib/security';
import { getPublicLibraryOaiIdentifyMetadata, listPublicLibraryBooksForOaiPmh, listPublicLibraryOaiPmhPage } from '@/lib/biblioteca/public-biblioteca';
import { getOaiPmhPageRequest, getOaiPmhWorkId, respondOaiPmh } from '@/lib/biblioteca/oai-pmh';

export const dynamic = 'force-dynamic';
const MAX_POST_BODY_BYTES = 8_192;
const MAX_REQUEST_URL_BYTES = 8_192;
const MAX_RESPONSE_BYTES = 5_000_000;
const allowedArguments: Record<string, ReadonlySet<string>> = {
  Identify: new Set(),
  ListMetadataFormats: new Set(['identifier']),
  ListSets: new Set(),
  GetRecord: new Set(['identifier', 'metadataPrefix']),
  ListIdentifiers: new Set(['from', 'until', 'set', 'metadataPrefix']),
  ListRecords: new Set(['from', 'until', 'set', 'metadataPrefix']),
};

function requestNeedsCatalog(params: URLSearchParams) {
  const verbs = params.getAll('verb');
  if (verbs.length !== 1 || !allowedArguments[verbs[0]]) return false;
  const verb = verbs[0];
  const names = [...new Set(params.keys())];
  if (names.some((name) => params.getAll(name).length > 1)) return false;
  if (names.some((name) => name !== 'verb' && !allowedArguments[verb].has(name)
    && !(name === 'resumptionToken' && ['ListRecords', 'ListIdentifiers'].includes(verb)))) return false;
  if (params.has('resumptionToken') && names.some((name) => name !== 'verb' && name !== 'resumptionToken')) return false;
  if (verb === 'ListSets') return false;
  if (verb === 'ListMetadataFormats') return params.has('identifier');
  if (['GetRecord', 'ListRecords', 'ListIdentifiers'].includes(verb)) {
    if (!params.has('resumptionToken') && !params.has('metadataPrefix')) return false;
    if (params.has('metadataPrefix') && params.get('metadataPrefix') !== 'oai_dc') return false;
  }
  if (['ListRecords', 'ListIdentifiers'].includes(verb) && !getOaiPmhPageRequest(params)) return false;
  if (verb === 'GetRecord' && !params.has('identifier')) return false;
  return true;
}

async function loadBooksForRequest(params: URLSearchParams, requestUrl: string) {
  if (!requestNeedsCatalog(params)) return [];
  const verb = params.get('verb');
  if (verb === 'Identify') return [];
  if (verb === 'GetRecord' || (verb === 'ListMetadataFormats' && params.has('identifier'))) {
    const workId = getOaiPmhWorkId(params.get('identifier'), requestUrl);
    return workId ? listPublicLibraryBooksForOaiPmh(workId) : [];
  }
  return listPublicLibraryBooksForOaiPmh();
}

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
  if (Buffer.byteLength(xml, 'utf8') > MAX_RESPONSE_BYTES) {
    return new Response('A resposta OAI-PMH excedeu o limite de 5 MB.', {
      status: 413,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
    });
  }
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
    getPublicSiteOrigin();
    const params = new URL(request.url).searchParams;
    const pageRequest = requestNeedsCatalog(params) ? getOaiPmhPageRequest(params) : null;
    const listPage = pageRequest ? await listPublicLibraryOaiPmhPage(pageRequest) : null;
    const books = listPage ? listPage.books : await loadBooksForRequest(params, request.url);
    const identifyMetadata = params.get('verb') === 'Identify' && requestNeedsCatalog(params)
      ? await getPublicLibraryOaiIdentifyMetadata()
      : undefined;
    return xmlResponse(respondOaiPmh(params, request.url, books, site.email, undefined, identifyMetadata, listPage ?? undefined));
  } catch {
    return new Response('Serviço OAI-PMH temporariamente indisponível.', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }
}

export async function POST(request: Request) {
  if (requestUrlTooLarge(request)) return requestUrlTooLargeResponse();
  try {
    getPublicSiteOrigin();
  } catch {
    return new Response('Serviço OAI-PMH temporariamente indisponível.', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }
  const parsed = await readPostParams(request);
  if (parsed instanceof Response) return parsed;
  try {
    const pageRequest = requestNeedsCatalog(parsed) ? getOaiPmhPageRequest(parsed) : null;
    const listPage = pageRequest ? await listPublicLibraryOaiPmhPage(pageRequest) : null;
    const books = listPage ? listPage.books : await loadBooksForRequest(parsed, request.url);
    const identifyMetadata = parsed.get('verb') === 'Identify' && requestNeedsCatalog(parsed)
      ? await getPublicLibraryOaiIdentifyMetadata()
      : undefined;
    return xmlResponse(respondOaiPmh(parsed, request.url, books, site.email, undefined, identifyMetadata, listPage ?? undefined));
  } catch {
    return new Response('Serviço OAI-PMH temporariamente indisponível.', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }
}
