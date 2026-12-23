import { describe, expect, it } from 'vitest';
import { XMLParser, XMLValidator } from 'fast-xml-parser';
import { serializeModsRecord } from '@/lib/biblioteca/mods-xml';
import type { PublicLibraryBook } from '@/lib/biblioteca/public-biblioteca';

const book = {
  id: '11111111-2222-4333-8444-555555555555',
  titulo: 'Ação & memória <local>',
  autor: 'Autora GEEF',
  editora: 'Editora GEEF',
  categoria: 'Livro',
  sinopse: 'Descrição pública.',
  capa_url: null,
  publico: 'adultos',
  autores: [
    { nome: 'Autora GEEF', papel: 'autor', ordem: 1 },
    { nome: 'Tradutora GEEF', papel: 'tradutor', ordem: 2 },
    { nome: 'Editora GEEF', papel: 'editor', ordem: 3 },
    { nome: 'Organizador GEEF', papel: 'organizador', ordem: 4 },
    { nome: 'Ilustradora GEEF', papel: 'ilustrador', ordem: 5 },
  ],
  livro: [{
    isbn: '9780000000000', idioma: 'Português', serie: 'Série GEEF', edicao: '2ª edição',
    ano_publicacao: 2026, descricao_fisica: '120 páginas', local_publicacao: 'Recife',
    classificacao: '133.9', numero_chamada: 'K18', atualizado_em: '2026-12-23T10:00:00Z',
    identificadores: [{ tipo: 'outro', valor: 'GEEF: 12 & 13' }],
  }],
  exemplares: [{ id: 'copy-secret', situacao: 'emprestado' }],
  documentos_digitais: [{ id: 'digital-secret', titulo: 'Arquivo restrito', nome_arquivo: 'restrito.pdf' }],
  assuntos: [{ id: 'subject-1', nome: 'História & memória', principal: true }],
  marcadores: [{ id: 'marker-1', nome: 'interno', url: null }],
  campos_personalizados: [{ id: 'field-1', nome: 'campo interno', tipo: 'texto', valor: 'segredo' }],
} satisfies PublicLibraryBook;

function parseMods(xml: string) {
  expect(XMLValidator.validate(xml)).toBe(true);
  return new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@_', parseTagValue: false }).parse(xml).mods;
}

describe('exportação MODS pública da Biblioteca', () => {
  it('gera ficha MODS válida com os metadados bibliográficos públicos', () => {
    const xml = serializeModsRecord(book);
    const record = parseMods(xml);

    expect(record['@_ID']).toBe(`work-${book.id}`);
    expect(record['@_version']).toBe('3.8');
    expect(record['@_xsi:schemaLocation']).toContain('mods-3-8.xsd');
    expect(record.titleInfo.title).toBe(book.titulo);
    expect(record.name).toEqual([
      { '@_type': 'personal', namePart: 'Autora GEEF', role: { roleTerm: { '@_type': 'text', '@_authority': 'marcrelator', '#text': 'author' } } },
      { '@_type': 'personal', namePart: 'Tradutora GEEF', role: { roleTerm: { '@_type': 'text', '@_authority': 'marcrelator', '#text': 'translator' } } },
      { '@_type': 'personal', namePart: 'Editora GEEF', role: { roleTerm: { '@_type': 'text', '@_authority': 'marcrelator', '#text': 'editor' } } },
      { '@_type': 'personal', namePart: 'Organizador GEEF', role: { roleTerm: { '@_type': 'text', '@_authority': 'marcrelator', '#text': 'organizer' } } },
      { '@_type': 'personal', namePart: 'Ilustradora GEEF', role: { roleTerm: { '@_type': 'text', '@_authority': 'marcrelator', '#text': 'illustrator' } } },
    ]);
    expect(record.identifier).toEqual([
      { '@_type': 'isbn', '#text': '9780000000000' },
      { '@_type': 'local', '#text': 'GEEF: 12 & 13' },
    ]);
    expect(record.originInfo.publisher).toBe(book.editora);
    expect(record.originInfo.dateIssued).toBe('2026');
    expect(record.language.languageTerm).toEqual({ '@_type': 'text', '#text': 'Português' });
    expect(record.subject.topic).toBe('História & memória');
    expect(record.location.shelfLocator).toBe('K18');
    expect(record.recordInfo.recordChangeDate).toEqual({ '@_encoding': 'w3cdtf', '#text': '2026-12-23' });
  });

  it('escapa conteúdo bibliográfico e não publica identificadores operacionais ou anexos', () => {
    const xml = serializeModsRecord(book);

    expect(xml).toContain('Ação &amp; memória &lt;local&gt;');
    expect(xml).not.toContain('copy-secret');
    expect(xml).not.toContain('digital-secret');
    expect(xml).not.toContain('restrito.pdf');
    expect(xml).not.toContain('segredo');
  });

  it('limita assuntos e cada campo antes de serializar', () => {
    const oversized = {
      ...book,
      titulo: 'x'.repeat(20_000),
      autores: Array.from({ length: 80 }, (_, index) => ({ nome: `Nome-${index}`.repeat(300), papel: 'autor', ordem: index + 1 })),
      assuntos: Array.from({ length: 40 }, (_, index) => ({ id: `subject-${index}`, nome: `s${index}`.repeat(300), principal: index === 0 })),
    } satisfies PublicLibraryBook;
    const xml = serializeModsRecord(oversized);
    const record = parseMods(xml);
    const subjects = Array.isArray(record.subject) ? record.subject : [record.subject];
    const names = Array.isArray(record.name) ? record.name : [record.name];

    expect(record.titleInfo.title).toHaveLength(2_000);
    expect(subjects).toHaveLength(20);
    expect(names).toHaveLength(50);
    expect(new TextEncoder().encode(xml).byteLength).toBeLessThan(128_000);
  });
});
