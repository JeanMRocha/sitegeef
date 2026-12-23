import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getOaiPmhWorkId, respondOaiPmh } from '@/lib/biblioteca/oai-pmh';
import type { PublicLibraryBook } from '@/lib/biblioteca/public-biblioteca';

function book(id: string, title = 'Livro <GEEF> & QA', updated = '2026-12-22T10:00:00Z') {
  return {
    id,
    titulo: title,
    autor: 'Autor QA',
    editora: 'Editora QA',
    categoria: 'Doutrina',
    sinopse: 'Descrição pública',
    capa_url: null,
    publico: 'geral',
    livro: [{ isbn: '9780000000001', idioma: 'pt-BR', serie: null, edicao: null, ano_publicacao: 2024, descricao_fisica: '120 páginas', local_publicacao: 'Brasil', classificacao: '133.9', numero_chamada: 'A1', atualizado_em: updated, identificadores: [{ tipo: 'doi', valor: '10.0000/qa' }] }],
    exemplares: [],
    documentos_digitais: [],
    assuntos: [{ id: 'subject-id', nome: 'Estudo', principal: true }],
    marcadores: [],
    campos_personalizados: [],
  } as unknown as PublicLibraryBook;
}

const endpoint = 'https://geef.org.br/api/biblioteca/oai-pmh';
const email = 'contatogeef@gmail.com';

afterEach(() => vi.unstubAllEnvs());
beforeEach(() => vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://geef.org.br'));

describe('provedor OAI-PMH do catálogo público', () => {
  it('extrai o UUID de registro somente para o host do repositório', () => {
    const id = '11111111-1111-4111-8111-111111111111';
    expect(getOaiPmhWorkId(`oai:geef.org.br:biblioteca:${id}`, endpoint)).toBe(id);
    expect(getOaiPmhWorkId(`oai:outro.example:biblioteca:${id}`, endpoint)).toBeNull();
    expect(getOaiPmhWorkId('oai:geef.org.br:biblioteca:nao-uuid', endpoint)).toBeNull();
  });

  it('não deriva identificadores OAI do host recebido na requisição', () => {
    const id = '11111111-1111-4111-8111-111111111111';
    const attackerRequest = 'https://attacker.example/api/biblioteca/oai-pmh';
    expect(getOaiPmhWorkId(`oai:geef.org.br:biblioteca:${id}`, attackerRequest)).toBe(id);
    expect(getOaiPmhWorkId(`oai:attacker.example:biblioteca:${id}`, attackerRequest)).toBeNull();
  });

  it('identifica o repositório com protocolo, granularidade e contato', () => {
    const xml = respondOaiPmh(new URLSearchParams('verb=Identify'), endpoint, [book('11111111-1111-4111-8111-111111111111')], email);
    expect(xml).toContain('<protocolVersion>2.0</protocolVersion>');
    expect(xml).toContain('<granularity>YYYY-MM-DD</granularity>');
    expect(xml).toContain(email);
    expect(xml).toContain('<deletedRecord>no</deletedRecord>');
  });

  it('mantém identificadores estáveis no domínio público configurado', () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://www.geef.com.br');
    const id = '11111111-1111-4111-8111-111111111111';
    const identify = respondOaiPmh(new URLSearchParams('verb=Identify'), 'http://localhost:3500/api/biblioteca/oai-pmh', [book(id)], email);
    const record = respondOaiPmh(new URLSearchParams(`verb=GetRecord&identifier=oai%3Awww.geef.com.br%3Abiblioteca%3A${id}&metadataPrefix=oai_dc`), 'http://localhost:3500/api/biblioteca/oai-pmh', [book(id)], email);

    expect(identify).toContain('<baseURL>https://www.geef.com.br/api/biblioteca/oai-pmh</baseURL>');
    expect(identify).toContain('<repositoryIdentifier>www.geef.com.br</repositoryIdentifier>');
    expect(record).toContain(`<identifier>oai:www.geef.com.br:biblioteca:${id}</identifier>`);
  });

  it('lista formatos e conjunto público sem divulgar rascunhos', () => {
    const formats = respondOaiPmh(new URLSearchParams('verb=ListMetadataFormats'), endpoint, [], email);
    const sets = respondOaiPmh(new URLSearchParams('verb=ListSets'), endpoint, [], email);
    expect(formats).toContain('<metadataPrefix>oai_dc</metadataPrefix>');
    expect(sets).toContain('<setSpec>biblioteca-publica</setSpec>');
  });

  it('emite Dublin Core escapado com identificadores e assuntos públicos', () => {
    const id = '11111111-1111-4111-8111-111111111111';
    const xml = respondOaiPmh(new URLSearchParams('verb=GetRecord&identifier=oai%3Ageef.org.br%3Abiblioteca%3A' + id + '&metadataPrefix=oai_dc'), endpoint, [book(id)], email);
    expect(xml).toContain('<dc:title>Livro &lt;GEEF&gt; &amp; QA</dc:title>');
    expect(xml).toContain('<dc:subject>Estudo</dc:subject>');
    expect(xml).toContain('<dc:identifier>urn:uuid:' + id + '</dc:identifier>');
    expect(xml).toContain('<dc:identifier>doi:10.0000/qa</dc:identifier>');
  });

  it('aplica intervalo inclusivo de datestamp e setSpec', () => {
    const params = new URLSearchParams('verb=ListIdentifiers&metadataPrefix=oai_dc&from=2026-12-22&until=2026-12-22&set=biblioteca-publica');
    const xml = respondOaiPmh(params, endpoint, [
      book('11111111-1111-4111-8111-111111111111', 'Incluído', '2026-12-22T10:00:00Z'),
      book('22222222-2222-4222-8222-222222222222', 'Antigo', '2026-12-21T23:00:00Z'),
    ], email);
    expect(xml).toContain('<ListIdentifiers>');
    expect(xml).toContain('<identifier>oai:geef.org.br:biblioteca:11111111-1111-4111-8111-111111111111</identifier>');
    expect(xml).not.toContain('22222222-2222-4222-8222-222222222222');
  });

  it('pagina ListRecords com token opaco e valida retomada', () => {
    const tokenSecret = 'qa-oai-resumption-secret';
    const records = Array.from({ length: 101 }, (_, index) => {
      const id = String(index + 1).padStart(12, '0');
      return book(`11111111-1111-4111-8111-${id}`, `Livro ${index + 1}`);
    });
    const first = respondOaiPmh(new URLSearchParams('verb=ListRecords&metadataPrefix=oai_dc'), endpoint, records, email, tokenSecret);
    const token = first.match(/<resumptionToken[^>]*>([^<]+)<\/resumptionToken>/)?.[1];
    expect(first.match(/<record>/g)).toHaveLength(100);
    expect(token).toBeTruthy();
    const next = respondOaiPmh(new URLSearchParams(`verb=ListRecords&resumptionToken=${encodeURIComponent(token ?? '')}`), endpoint, records, email, tokenSecret);
    expect(next.match(/<record>/g)).toHaveLength(1);
    expect(next).toContain('<resumptionToken cursor="100" completeListSize="101" />');
    expect(respondOaiPmh(new URLSearchParams('verb=ListRecords&resumptionToken=invalid'), endpoint, records, email, tokenSecret)).toContain('code="badResumptionToken"');
    const [payload, signature] = (token ?? '').split('.');
    const alteredPayload = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')), offset: 101 })).toString('base64url');
    const alteredToken = `${alteredPayload}.${signature}`;
    expect(respondOaiPmh(new URLSearchParams(`verb=ListRecords&resumptionToken=${encodeURIComponent(alteredToken)}`), endpoint, records, email, tokenSecret)).toContain('code="badResumptionToken"');
    expect(respondOaiPmh(new URLSearchParams(`verb=ListRecords&resumptionToken=${encodeURIComponent(token ?? '')}`), endpoint, records, email, 'rotated-secret')).toContain('code="badResumptionToken"');
  });

  it('renderiza uma página carregada pelo banco com o total global do conjunto', () => {
    const tokenSecret = 'qa-oai-database-page-secret';
    const firstId = '11111111-1111-4111-8111-000000000001';
    const page = Array.from({ length: 100 }, (_, index) => {
      const suffix = String(index + 1).padStart(12, '0');
      return book(`11111111-1111-4111-8111-${suffix}`, `Página ${index + 1}`);
    });
    const first = respondOaiPmh(
      new URLSearchParams('verb=ListRecords&metadataPrefix=oai_dc&from=2026-12-23'),
      endpoint, page, email, tokenSecret, undefined, { total: 205, offset: 0 },
    );
    expect(first.match(/<record>/g)).toHaveLength(100);
    expect(first).toContain('completeListSize="205"');
    expect(first).toContain(firstId);
    const token = first.match(/<resumptionToken[^>]*>([^<]+)<\/resumptionToken>/)?.[1];
    expect(token).toBeTruthy();
    const next = respondOaiPmh(
      new URLSearchParams(`verb=ListRecords&resumptionToken=${encodeURIComponent(token ?? '')}`),
      endpoint, page, email, tokenSecret, undefined, { total: 205, offset: 100 },
    );
    expect(next).toContain('completeListSize="205"');
  });

  it('não emite cursor paginado sem uma chave de assinatura', () => {
    const records = Array.from({ length: 101 }, (_, index) => {
      const id = String(index + 1).padStart(12, '0');
      return book(`11111111-1111-4111-8111-${id}`, `Livro ${index + 1}`);
    });
    expect(() => respondOaiPmh(
      new URLSearchParams('verb=ListRecords&metadataPrefix=oai_dc'), endpoint, records, email, '',
    )).toThrow('chave de serviço');
  });

  it('retorna os códigos OAI-PMH para argumentos ausentes, repetidos e inválidos', () => {
    expect(respondOaiPmh(new URLSearchParams(), endpoint, [], email)).toContain('code="badVerb"');
    expect(respondOaiPmh(new URLSearchParams('verb=GetRecord'), endpoint, [], email)).toContain('code="badArgument"');
    expect(respondOaiPmh(new URLSearchParams('verb=ListRecords&metadataPrefix=marc21'), endpoint, [], email)).toContain('code="cannotDisseminateFormat"');
    expect(respondOaiPmh(new URLSearchParams('verb=ListIdentifiers&metadataPrefix=oai_dc&from=2026-02-30'), endpoint, [], email)).toContain('code="badArgument"');
    expect(respondOaiPmh(new URLSearchParams('verb=ListRecords&metadataPrefix=oai_dc&from='), endpoint, [], email)).toContain('code="badArgument"');
    expect(respondOaiPmh(new URLSearchParams('verb=ListRecords&metadataPrefix=oai_dc&set='), endpoint, [], email)).toContain('code="noRecordsMatch"');
    expect(respondOaiPmh(new URLSearchParams('verb=ListRecords&metadataPrefix=oai_dc&metadataPrefix=oai_dc'), endpoint, [], email)).toContain('code="badArgument"');
  });
});
