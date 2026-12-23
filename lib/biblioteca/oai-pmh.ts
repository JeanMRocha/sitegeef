import type { PublicLibraryBook } from './public-biblioteca';
import { getPublicBookCoverUrl } from './public-cover';
import { getPublicSiteOrigin } from '@/lib/security';
import { createHmac, timingSafeEqual } from 'node:crypto';

const namespace = 'http://www.openarchives.org/OAI/2.0/';
const dcNamespace = 'http://www.openarchives.org/OAI/2.0/oai_dc/';
const dcSchema = 'http://www.openarchives.org/OAI/2.0/oai_dc.xsd';
const setSpec = 'biblioteca-publica';
const pageSize = 100;
const validVerbs = new Set(['Identify', 'ListMetadataFormats', 'ListSets', 'GetRecord', 'ListIdentifiers', 'ListRecords']);
const allowedArguments: Record<string, Set<string>> = {
  Identify: new Set(),
  ListMetadataFormats: new Set(['identifier']),
  ListSets: new Set(),
  GetRecord: new Set(['identifier', 'metadataPrefix']),
  ListIdentifiers: new Set(['from', 'until', 'set', 'metadataPrefix']),
  ListRecords: new Set(['from', 'until', 'set', 'metadataPrefix']),
};

type RecordView = { book: PublicLibraryBook; identifier: string; datestamp: string };
type ListToken = { version: 1; offset: number; from: string | null; until: string | null; set: string | null; verb: 'ListRecords' | 'ListIdentifiers' };
export type OaiPmhPageRequest = Pick<ListToken, 'offset' | 'from' | 'until' | 'set' | 'verb'>;

function escapeXml(value: unknown) {
  return String(value ?? '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

function dateOnly(value: string) {
  const parsed = new Date(`${value}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) return null;
  return value;
}

function recordDate(book: PublicLibraryBook) {
  const value = book.livro[0]?.atualizado_em;
  const parsed = value ? new Date(value) : null;
  return parsed && !Number.isNaN(parsed.getTime()) ? parsed.toISOString().slice(0, 10) : '2000-01-01';
}

function repositoryBaseUrl(requestUrl: string) {
  const request = new URL(requestUrl);
  return `${getPublicSiteOrigin()}${request.pathname}`;
}

function repositoryIdentifier(requestUrl: string, id: string) {
  const hostname = new URL(repositoryBaseUrl(requestUrl)).hostname.toLowerCase();
  return `oai:${hostname}:biblioteca:${id}`;
}

export function getOaiPmhWorkId(identifier: string | null, requestUrl: string) {
  if (!identifier) return null;
  const prefix = `oai:${new URL(repositoryBaseUrl(requestUrl)).hostname.toLowerCase()}:biblioteca:`;
  if (!identifier.toLowerCase().startsWith(prefix)) return null;
  const workId = identifier.slice(prefix.length);
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(workId) ? workId : null;
}

function metadata(book: PublicLibraryBook) {
  const catalog = book.livro[0];
  const entries: Array<[string, unknown]> = [
    ['dc:title', book.titulo], ['dc:creator', book.autor], ['dc:publisher', book.editora],
    ['dc:description', book.sinopse], ['dc:language', catalog?.idioma],
    ['dc:date', catalog?.ano_publicacao], ['dc:type', book.categoria || 'Texto'],
    ['dc:format', catalog?.descricao_fisica], ['dc:coverage', catalog?.local_publicacao],
    ['dc:relation', catalog?.serie], ['dc:identifier', `urn:uuid:${book.id}`],
    ['dc:identifier', catalog?.isbn], ['dc:identifier', catalog?.classificacao],
    ['dc:identifier', catalog?.numero_chamada], ['dc:relation', getPublicBookCoverUrl(book.capa_url)],
  ];
  for (const subject of book.assuntos) entries.push(['dc:subject', subject.nome]);
  for (const identifier of catalog?.identificadores ?? []) entries.push(['dc:identifier', `${identifier.tipo}:${identifier.valor}`]);
  for (const field of book.campos_personalizados) entries.push(['dc:description', `${field.nome}: ${field.valor}`]);
  return `<oai_dc:dc xmlns:oai_dc="${dcNamespace}" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="${dcNamespace} ${dcSchema}">${entries
    .filter(([, value]) => value !== null && value !== undefined && String(value).trim() !== '')
    .map(([tag, value]) => `<${tag}>${escapeXml(value)}</${tag}>`).join('')}</oai_dc:dc>`;
}

function header(record: RecordView, includeSet = true) {
  return `<header><identifier>${escapeXml(record.identifier)}</identifier><datestamp>${record.datestamp}</datestamp>${includeSet ? `<setSpec>${setSpec}</setSpec>` : ''}</header>`;
}

function fullRecord(record: RecordView) {
  return `<record>${header(record)}<metadata>${metadata(record.book)}</metadata></record>`;
}

function decodeToken(value: string, secret: string): ListToken | null {
  try {
    const [payload, signature, ...extra] = value.split('.');
    if (!payload || !signature || extra.length) return null;
    const receivedSignature = Buffer.from(signature, 'base64url');
    const expectedSignature = createHmac('sha256', secret).update(payload).digest();
    if (receivedSignature.length !== expectedSignature.length || !timingSafeEqual(receivedSignature, expectedSignature)) return null;
    const token = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as ListToken;
    if (token.version !== 1 || !Number.isSafeInteger(token.offset) || token.offset < pageSize
      || !['ListRecords', 'ListIdentifiers'].includes(token.verb)
      || (token.from !== null && !dateOnly(token.from)) || (token.until !== null && !dateOnly(token.until))
      || (token.set !== null && token.set !== setSpec)) return null;
    return token;
  } catch {
    return null;
  }
}

export function getOaiPmhPageRequest(params: URLSearchParams, secret = process.env.GEEF_SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? ''): OaiPmhPageRequest | null {
  const verb = params.get('verb');
  if (verb !== 'ListRecords' && verb !== 'ListIdentifiers') return null;
  const tokenValue = params.get('resumptionToken');
  if (tokenValue !== null) {
    const token = secret ? decodeToken(tokenValue, secret) : null;
    return token?.verb === verb ? token : null;
  }
  const rawFrom = params.get('from');
  const rawUntil = params.get('until');
  const from = rawFrom ? dateOnly(rawFrom) : null;
  const until = rawUntil ? dateOnly(rawUntil) : null;
  const set = params.get('set');
  if ((rawFrom !== null && !from) || (rawUntil !== null && !until)
    || (from && until && from > until) || (set !== null && set !== setSpec)) return null;
  return { offset: 0, from, until, set, verb };
}

function encodeToken(token: ListToken, secret: string) {
  const payload = Buffer.from(JSON.stringify(token)).toString('base64url');
  const signature = createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

function setMetadata() {
  return `<set><setSpec>${setSpec}</setSpec><setName>Acervo público da Biblioteca GEEF</setName><setDescription><oai_dc:dc xmlns:oai_dc="${dcNamespace}" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Acervo público da Biblioteca GEEF</dc:title><dc:description>Obras ativas disponíveis no catálogo público da Biblioteca do Grupo Espírita Elias Francis.</dc:description></oai_dc:dc></setDescription></set>`;
}

export function respondOaiPmh(
  params: URLSearchParams,
  requestUrl: string,
  books: PublicLibraryBook[],
  adminEmail: string,
  tokenSecret = process.env.GEEF_SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? '',
  identifyMetadata?: { earliestDatestamp: string; sampleWorkId: string | null },
  pageInfo?: { total: number; offset: number },
) {
  const names = [...new Set([...params.keys()])];
  const verbValues = params.getAll('verb');
  const verb = verbValues[0] ?? '';
  const errors: Array<{ code: string; message: string }> = [];
  if (verbValues.length > 1) errors.push({ code: 'badArgument', message: 'O argumento verb deve aparecer uma única vez.' });
  else if (!validVerbs.has(verb)) errors.push({ code: 'badVerb', message: 'Verbo OAI-PMH não reconhecido.' });
  for (const name of names) if (name !== 'verb' && !allowedArguments[verb]?.has(name) && !(name === 'resumptionToken' && ['ListRecords', 'ListIdentifiers'].includes(verb))) {
    errors.push({ code: 'badArgument', message: `Argumento não permitido: ${name}.` });
  }
  for (const name of names) if (params.getAll(name).length > 1) errors.push({ code: 'badArgument', message: `Argumento repetido: ${name}.` });

  const tokenValue = params.get('resumptionToken');
  let token: ListToken | null = null;
  if (tokenValue !== null) {
    if (names.some((name) => name !== 'verb' && name !== 'resumptionToken')) errors.push({ code: 'badArgument', message: 'resumptionToken não pode ser combinado com outros argumentos.' });
    token = tokenSecret ? decodeToken(tokenValue, tokenSecret) : null;
    if (!token || token.verb !== verb) errors.push({ code: 'badResumptionToken', message: 'O token de retomada é inválido.' });
  }

  const metadataPrefix = token?.verb ? 'oai_dc' : params.get('metadataPrefix');
  if (['GetRecord', 'ListRecords', 'ListIdentifiers'].includes(verb) && !tokenValue && !metadataPrefix) errors.push({ code: 'badArgument', message: 'metadataPrefix é obrigatório.' });
  if (metadataPrefix && metadataPrefix !== 'oai_dc') errors.push({ code: 'cannotDisseminateFormat', message: 'Formato de metadados não suportado.' });
  const identifier = params.get('identifier');
  if (verb === 'GetRecord' && !identifier) errors.push({ code: 'badArgument', message: 'identifier é obrigatório.' });
  const requestedSet = token?.set ?? params.get('set');
  if ((params.has('set') || token?.set !== null && token?.set !== undefined)
    && requestedSet !== setSpec && ['ListRecords', 'ListIdentifiers'].includes(verb)) errors.push({ code: 'noRecordsMatch', message: 'O conjunto solicitado não existe.' });

  const from = token?.from ?? params.get('from');
  const until = token?.until ?? params.get('until');
  const validFrom = from ? dateOnly(from) : null;
  const validUntil = until ? dateOnly(until) : null;
  if ((from !== null && !validFrom) || (until !== null && !validUntil)) errors.push({ code: 'badArgument', message: 'As datas devem usar o formato YYYY-MM-DD válido.' });
  if (validFrom && validUntil && validFrom > validUntil) errors.push({ code: 'badArgument', message: 'from não pode ser posterior a until.' });

  const requestAttributes = names.filter((name) => name !== 'verb' && /^[A-Za-z][A-Za-z0-9_-]*$/.test(name))
    .map((name) => ` ${name}="${escapeXml(params.get(name))}"`).join('');
  const baseUrl = repositoryBaseUrl(requestUrl);
  const requestElement = `<request${verb ? ` verb="${escapeXml(verb)}"` : ''}${requestAttributes}>${escapeXml(baseUrl)}</request>`;
  const wrap = (body = '', errorBody = '') => `<?xml version="1.0" encoding="UTF-8"?><OAI-PMH xmlns="${namespace}" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="${namespace} http://www.openarchives.org/OAI/2.0/OAI-PMH.xsd"><responseDate>${new Date().toISOString()}</responseDate>${requestElement}${errorBody || body}</OAI-PMH>`;
  if (errors.length) {
    const errorBody = errors.map((error) => `<error code="${error.code}">${escapeXml(error.message)}</error>`).join('');
    return wrap('', errorBody);
  }

  const records: RecordView[] = books.map((book) => ({ book, identifier: repositoryIdentifier(requestUrl, book.id), datestamp: recordDate(book) }));
  let body = '';
  if (verb === 'Identify') {
    const earliest = identifyMetadata?.earliestDatestamp ?? records.map((record) => record.datestamp).sort()[0] ?? '2000-01-01';
    const sampleWorkId = identifyMetadata?.sampleWorkId ?? records[0]?.book.id ?? '00000000-0000-4000-8000-000000000000';
    body = `<Identify><repositoryName>Biblioteca GEEF</repositoryName><baseURL>${escapeXml(baseUrl)}</baseURL><protocolVersion>2.0</protocolVersion><adminEmail>${escapeXml(adminEmail)}</adminEmail><earliestDatestamp>${escapeXml(earliest)}</earliestDatestamp><deletedRecord>no</deletedRecord><granularity>YYYY-MM-DD</granularity><description><oai-identifier xmlns="http://www.openarchives.org/OAI/2.0/oai-identifier" xsi:schemaLocation="http://www.openarchives.org/OAI/2.0/oai-identifier http://www.openarchives.org/OAI/2.0/oai-identifier.xsd"><scheme>oai</scheme><repositoryIdentifier>${escapeXml(new URL(baseUrl).hostname)}</repositoryIdentifier><delimiter>:</delimiter><sampleIdentifier>${escapeXml(repositoryIdentifier(requestUrl, sampleWorkId))}</sampleIdentifier></oai-identifier></description></Identify>`;
  } else if (verb === 'ListMetadataFormats') {
    if (identifier && !records.some((record) => record.identifier === identifier)) return wrap('', `<error code="idDoesNotExist">O identificador não existe neste repositório.</error>`);
    body = `<ListMetadataFormats><metadataFormat><metadataPrefix>oai_dc</metadataPrefix><schema>${dcSchema}</schema><metadataNamespace>${dcNamespace}</metadataNamespace></metadataFormat></ListMetadataFormats>`;
  } else if (verb === 'ListSets') {
    body = `<ListSets>${setMetadata()}</ListSets>`;
  } else if (verb === 'GetRecord') {
    const record = records.find((item) => item.identifier === identifier);
    if (!record) return wrap('', `<error code="idDoesNotExist">O identificador não existe neste repositório.</error>`);
    body = `<GetRecord>${fullRecord(record)}</GetRecord>`;
  } else if (verb === 'ListRecords' || verb === 'ListIdentifiers') {
    const filtered = pageInfo ? records : records.filter((record) => (!validFrom || record.datestamp >= validFrom)
      && (!validUntil || record.datestamp <= validUntil) && (!requestedSet || requestedSet === setSpec))
      .sort((a, b) => a.identifier < b.identifier ? -1 : a.identifier > b.identifier ? 1 : 0);
    const total = pageInfo?.total ?? filtered.length;
    if (!total) return wrap('', `<error code="noRecordsMatch">Nenhum registro corresponde aos argumentos informados.</error>`);
    const offset = pageInfo?.offset ?? token?.offset ?? 0;
    if (offset >= total) return wrap('', `<error code="badResumptionToken">O token de retomada não aponta para resultados disponíveis.</error>`);
    const page = pageInfo ? filtered : filtered.slice(offset, offset + pageSize);
    if (pageInfo && page.length !== Math.min(pageSize, total - offset)) {
      return wrap('', `<error code="badResumptionToken">O conjunto mudou durante a coleta. Reinicie a listagem.</error>`);
    }
    const rows = page.map((record) => verb === 'ListIdentifiers' ? header(record) : fullRecord(record)).join('');
    const next = offset + page.length;
    if (next < total && !tokenSecret) throw new Error('A chave de serviço é necessária para assinar tokens OAI-PMH.');
    const resumptionToken = next < total
      ? `<resumptionToken cursor="${next}" completeListSize="${total}">${encodeToken({ version: 1, offset: next, from: validFrom, until: validUntil, set: requestedSet ?? null, verb }, tokenSecret)}</resumptionToken>`
      : `<resumptionToken cursor="${offset}" completeListSize="${total}" />`;
    body = `<${verb}>${rows}${resumptionToken}</${verb}>`;
  }
  return wrap(body);
}
