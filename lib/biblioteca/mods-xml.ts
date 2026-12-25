import type { PublicLibraryBook } from '@/lib/biblioteca/public-biblioteca';

const MODS_NS = 'http://www.loc.gov/mods/v3';
const FIELD_LIMIT = 2_000;
const SUBJECT_LIMIT = 20;
const IDENTIFIER_LIMIT = 20;

function xmlText(value: unknown) {
  return String(value ?? '').slice(0, FIELD_LIMIT)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function element(name: string, value: unknown) {
  const text = xmlText(value);
  return text ? `<${name}>${text}</${name}>` : '';
}

function identifierType(type: string) {
  switch (type) {
    case 'isbn': return 'isbn';
    case 'issn': return 'issn';
    case 'doi': return 'doi';
    case 'uri': return 'uri';
    case 'local': return 'local';
    default: return 'local';
  }
}

function validDate(value: string | null | undefined) {
  if (!value || !/^\d{4}(?:-\d{2}(?:-\d{2})?)?$/.test(value)) return '';
  return `<recordChangeDate encoding="w3cdtf">${value}</recordChangeDate>`;
}

function modsRole(papel: string) {
  switch (papel) {
    case 'organizador': return 'organizer';
    case 'tradutor': return 'translator';
    case 'ilustrador': return 'illustrator';
    case 'editor': return 'editor';
    default: return 'author';
  }
}

export function serializeModsRecord(book: PublicLibraryBook) {
  const catalog = book.livro[0];
  const title = element('title', book.titulo);
  const authors = book.autores?.length
    ? book.autores.slice(0, 50)
    : book.autor ? [{ nome: book.autor, papel: 'autor', ordem: 1 }] : [];
  const names = authors.map((author) =>
    `<name type="personal"><namePart>${xmlText(author.nome)}</namePart><role><roleTerm type="text" authority="marcrelator">${modsRole(author.papel)}</roleTerm></role></name>`,
  ).join('');
  const identifiers = [
    ...(catalog?.isbn ? [{ tipo: 'isbn', valor: catalog.isbn }] : []),
    ...(catalog?.identificadores ?? []),
  ].slice(0, IDENTIFIER_LIMIT).map((item) =>
    `<identifier type="${identifierType(item.tipo)}">${xmlText(item.valor)}</identifier>`,
  ).join('');
  const subjects = book.assuntos.slice(0, SUBJECT_LIMIT).map((subject) =>
    `<subject>${element('topic', subject.nome)}</subject>`,
  ).join('');
  const origin = [
    catalog?.local_publicacao
      ? `<place><placeTerm type="text">${xmlText(catalog.local_publicacao)}</placeTerm></place>`
      : '',
    element('publisher', book.editora),
    element('dateIssued', catalog?.ano_publicacao),
    element('edition', catalog?.edicao),
  ].join('');
  const language = catalog?.idioma
    ? `<language><languageTerm type="text">${xmlText(catalog.idioma)}</languageTerm></language>`
    : '';
  const physicalDescription = element('extent', catalog?.descricao_fisica);
  const classification = catalog?.classificacao
    ? `<classification>${xmlText(catalog.classificacao)}</classification>`
    : '';
  const location = [
    element('physicalLocation', 'Biblioteca GEEF'),
    element('shelfLocator', catalog?.numero_chamada),
  ].join('');

  return `<?xml version="1.0" encoding="UTF-8"?>` +
    `<mods xmlns="${MODS_NS}" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" ` +
    `xsi:schemaLocation="${MODS_NS} http://www.loc.gov/standards/mods/v3/mods-3-8.xsd" ` +
    `version="3.8" ID="work-${xmlText(book.id)}">` +
    `<titleInfo>${title}</titleInfo>${names}<typeOfResource>text</typeOfResource>` +
    `${origin ? `<originInfo>${origin}</originInfo>` : ''}` +
    `${physicalDescription ? `<physicalDescription>${physicalDescription}</physicalDescription>` : ''}` +
    `${language}${book.sinopse ? element('abstract', book.sinopse) : ''}` +
    `${subjects}${classification}${identifiers}${location ? `<location>${location}</location>` : ''}` +
    `<recordInfo><recordContentSource>Biblioteca GEEF</recordContentSource>${validDate(catalog?.atualizado_em?.slice(0, 10))}</recordInfo>` +
    `</mods>`;
}
