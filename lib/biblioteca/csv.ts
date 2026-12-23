import { getPublicBookCoverUrl } from '@/lib/biblioteca/public-cover';

export const BIBLIOTECA_CSV_MAX_ROWS = 100_001;
export const BIBLIOTECA_CSV_MAX_BYTES = 25_000_000;
const BIBLIOTECA_CSV_MAX_CELL_CHARACTERS = 1_000_000;

export class BibliotecaCsvLimitError extends Error {
  constructor() {
    super('A exportação CSV excedeu o limite de linhas ou 25 MB. Aplique filtros e tente novamente.');
  }
}

export function escapeBibliotecaCsvCell(value: unknown) {
  const raw = String(value ?? '');
  const safe = /^[\u0000-\u001f]/.test(raw) || /^[\s]*[=+\-@]/u.test(raw) ? `'${raw}` : raw;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function serializeBibliotecaCsv(rows: unknown[][]) {
  return `\uFEFF${rows.map((row) => row.map(escapeBibliotecaCsvCell).join(',')).join('\r\n')}`;
}

export function serializeBibliotecaCsvBounded(
  rows: unknown[][],
  options: { delimiter?: string; maxRows?: number; maxBytes?: number } = {},
) {
  const delimiter = options.delimiter ?? ',';
  const maxRows = options.maxRows ?? BIBLIOTECA_CSV_MAX_ROWS;
  const maxBytes = options.maxBytes ?? BIBLIOTECA_CSV_MAX_BYTES;
  if (rows.length > maxRows) throw new BibliotecaCsvLimitError();

  const encoder = new TextEncoder();
  const delimiterBytes = encoder.encode(delimiter).byteLength;
  let totalBytes = 3;
  const lines: string[] = [];
  for (const [rowIndex, row] of rows.entries()) {
    const cells: string[] = [];
    let lineBytes = rowIndex ? 2 : 0;
    for (const [cellIndex, value] of row.entries()) {
      const raw = String(value ?? '');
      if (raw.length > BIBLIOTECA_CSV_MAX_CELL_CHARACTERS) throw new BibliotecaCsvLimitError();
      const cell = escapeBibliotecaCsvCell(raw);
      lineBytes += encoder.encode(cell).byteLength + (cellIndex ? delimiterBytes : 0);
      if (totalBytes + lineBytes > maxBytes) throw new BibliotecaCsvLimitError();
      cells.push(cell);
    }
    totalBytes += lineBytes;
    lines.push(cells.join(delimiter));
  }
  return `\uFEFF${lines.join('\r\n')}`;
}

export function parseBibliotecaCsv(input: string) {
  const text = input.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') { cell += '"'; index += 1; }
      else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === ',') { row.push(cell); cell = ''; }
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[index + 1] === '\n') index += 1;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += char;
  }
  if (quoted) throw new Error('CSV contém aspas sem fechamento.');
  if (cell.length || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

export const BIBLIOTECA_IMPORT_HEADERS = ['titulo', 'autores', 'editora', 'isbn', 'assunto', 'sinopse', 'publico'] as const;
const AUTHOR_ROLES = ['autor', 'organizador', 'tradutor', 'ilustrador', 'editor'] as const;
const IDENTIFIER_TYPES = ['isbn', 'issn', 'doi', 'oclc', 'codigo_barras', 'outro'] as const;

function parseCatalogAuthors(value: string, line: number) {
  if (!value.trim()) return [];
  return value.split(' | ').map((part, index) => {
    const roleMatch = part.match(/^\s*([^:]+):\s*(.+?)\s*$/);
    const papel = roleMatch ? roleMatch[1].trim().toLowerCase() : 'autor';
    const nome = (roleMatch ? roleMatch[2] : part).trim();
    if (!nome) throw new Error(`Linha ${line}: nome de autor vazio.`);
    if (!(AUTHOR_ROLES as readonly string[]).includes(papel)) throw new Error(`Linha ${line}: papel de autoria "${papel}" inválido.`);
    return { nome, papel, ordem: index + 1 };
  }).filter((author) => author.nome);
}

function parseAlternateIdentifiers(value: string, line: number) {
  if (!value) return [];
  return value.split(' | ').map((entry) => {
    const separator = entry.indexOf(':');
    if (separator < 1) throw new Error(`Linha ${line}: identificador alternativo inválido.`);
    const tipo = entry.slice(0, separator).trim().toLowerCase();
    const valor = entry.slice(separator + 1).trim();
    if (!(IDENTIFIER_TYPES as readonly string[]).includes(tipo) || valor.length < 2 || valor.length > 200) {
      throw new Error(`Linha ${line}: tipo ou valor de identificador alternativo inválido.`);
    }
    return { tipo, valor };
  });
}

function parseCustomCatalogFields(value: string, line: number) {
  if (!value.trim()) return {};
  let parsed: unknown;
  try { parsed = JSON.parse(value); } catch { throw new Error(`Linha ${line}: campos personalizados precisam estar em JSON válido.`); }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || Object.keys(parsed).length > 50) {
    throw new Error(`Linha ${line}: campos personalizados precisam ser um objeto com até 50 valores.`);
  }
  const fields: Record<string, string> = {};
  for (const [name, raw] of Object.entries(parsed)) {
    const key = name.trim();
    if (key.length < 2 || key.length > 120 || typeof raw !== 'string' || raw.length > 1000 || Object.hasOwn(fields, key)) {
      throw new Error(`Linha ${line}: definição ou valor de campo personalizado inválido.`);
    }
    fields[key] = raw;
  }
  return fields;
}

function parsePublicationYear(value: string, line: number) {
  if (!value) return null;
  if (!/^\d{4}$/.test(value)) throw new Error(`Linha ${line}: ano de publicação precisa ser um número inteiro de quatro dígitos.`);
  const year = Number(value);
  if (year < 1000 || year > 2200) throw new Error(`Linha ${line}: ano de publicação fora do intervalo 1000 a 2200.`);
  return year;
}

export function validateBibliotecaImportCsv(input: string) {
  const rows = parseBibliotecaCsv(input);
  const headers = rows.shift()?.map((header) => header.trim().toLowerCase()) ?? [];
  if (!BIBLIOTECA_IMPORT_HEADERS.every((header) => headers.includes(header))) {
    throw new Error(`Cabeçalho inválido. Use as colunas: ${BIBLIOTECA_IMPORT_HEADERS.join(', ')}.`);
  }
  const positions = Object.fromEntries(headers.map((header, index) => [header, index]));
  const records = rows.filter((values) => values.some((value) => value.trim())).map((values, index) => {
    const get = (key: string) => values[positions[key]]?.trim() ?? '';
    const titulo = get('titulo');
    if (!titulo) throw new Error(`Linha ${index + 2}: título obrigatório.`);
    const linha = index + 2;
    const autores = parseCatalogAuthors(get('autores'), linha);
    const autorPrincipal = autores.find((author) => author.papel === 'autor')?.nome ?? autores[0]?.nome ?? '';
    const identificadores = parseAlternateIdentifiers(get('identificadores_alternativos'), linha);
    const capaSource = get('capa_url');
    const capa_url = capaSource ? getPublicBookCoverUrl(capaSource) : null;
    if (capaSource && !capa_url) throw new Error(`Linha ${linha}: capa_url deve usar uma fonte HTTPS pública permitida ou um asset /brand/.`);
    return {
      titulo, autor: autorPrincipal, autores, editora: get('editora'), isbn: get('isbn'), categoria: get('assunto'),
      sinopse: get('sinopse'), capa_url, publico: get('publico'), tipo_material: get('tipo_material'), colecao: get('colecao'),
      idioma: get('idioma'), serie: get('serie'), identificadores,
      edicao: get('edicao'), ano_publicacao: parsePublicationYear(get('ano_publicacao'), linha), descricao_fisica: get('descricao_fisica'),
      local_publicacao: get('local_publicacao'), classificacao: get('classificacao'), numero_chamada: get('numero_chamada'),
      campos_personalizados: parseCustomCatalogFields(get('campos_personalizados'), linha), linha,
    };
  });
  if (records.some((record) => record.edicao.length > 80 || record.descricao_fisica.length > 240 || record.local_publicacao.length > 160 || record.classificacao.length > 80 || record.numero_chamada.length > 120)) {
    throw new Error('Edição aceita até 80 caracteres, descrição física até 240, local de publicação até 160, classificação até 80 e número de chamada até 120 caracteres.');
  }
  if (records.length < 1 || records.length > 500) throw new Error('O arquivo deve conter de 1 a 500 obras.');
  const seen = new Set<string>();
  const duplicateRows: number[] = [];
  for (const record of records) {
    const key = record.isbn ? `isbn:${record.isbn.toLowerCase().replace(/[^0-9x]/g, '')}` : `title:${record.titulo.trim().toLowerCase()}|${record.autor.toLowerCase()}`;
    if (seen.has(key)) duplicateRows.push(record.linha);
    seen.add(key);
  }
  if (duplicateRows.length) throw new Error(`Obras repetidas no arquivo nas linhas: ${duplicateRows.join(', ')}.`);
  return records;
}

export function validateExemplarImportCsv(input: string, allowedSituations: string[] = ['disponivel', 'danificado', 'perdido']) {
  const rows = parseBibliotecaCsv(input);
  const headers = rows.shift()?.map((header) => header.trim().toLowerCase()) ?? [];
  const required = ['codigo_exemplar', 'titulo', 'autor', 'isbn', 'situacao', 'conservacao', 'localizacao', 'origem'];
  if (!required.every((header) => headers.includes(header))) {
    throw new Error(`Cabeçalho inválido. Use as colunas: ${required.join(', ')}.`);
  }
  const positions = Object.fromEntries(headers.map((header, index) => [header, index]));
  const records = rows.filter((values) => values.some((value) => value.trim())).map((values, index) => {
    const get = (key: string) => values[positions[key]]?.trim() ?? '';
    const codigo = get('codigo_exemplar');
    const titulo = get('titulo');
    if (!codigo) throw new Error(`Linha ${index + 2}: código do exemplar obrigatório.`);
    if (!titulo) throw new Error(`Linha ${index + 2}: título obrigatório para localizar a obra.`);
    if (codigo.length > 120) throw new Error(`Linha ${index + 2}: código do exemplar excede 120 caracteres.`);
    const situacao = (get('situacao') || 'disponivel').toLowerCase();
    if (!allowedSituations.includes(situacao)) {
      throw new Error(`Linha ${index + 2}: situação "${situacao}" exige vínculo de circulação e não pode ser importada como exemplar isolado.`);
    }
    const date = (key: string) => {
      const value = get(key);
      if (!value) return null;
      const parsed = new Date(`${value}T00:00:00Z`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== value) {
        throw new Error(`Linha ${index + 2}: ${key} precisa usar uma data válida no formato AAAA-MM-DD.`);
      }
      return value;
    };
    const rawPrice = get('preco_aquisicao');
    const normalizedPrice = rawPrice.replace(',', '.');
    if (rawPrice && !/^\d{1,10}(?:\.\d{1,2})?$/.test(normalizedPrice)) throw new Error(`Linha ${index + 2}: preço de aquisição inválido; use até duas casas decimais.`);
    const data_pedido = date('data_pedido');
    const data_recebimento = date('data_recebimento');
    if (data_pedido && data_recebimento && data_recebimento < data_pedido) throw new Error(`Linha ${index + 2}: recebimento não pode ocorrer antes do pedido.`);
    return {
      codigo, titulo, autor: get('autor'), isbn: get('isbn'), situacao, conservacao: get('conservacao'), localizacao: get('localizacao'), origem: get('origem') || 'acervo',
      fornecedor: get('fornecedor'), numero_pedido: get('numero_pedido'), data_pedido, data_recebimento,
      numero_fatura: get('numero_fatura'), data_fatura: date('data_fatura'), preco_aquisicao: rawPrice ? Number(normalizedPrice) : null, linha: index + 2,
    };
  });
  if (records.some((record) => record.fornecedor.length > 200 || record.numero_pedido.length > 80 || record.numero_fatura.length > 100 || (record.preco_aquisicao !== null && record.preco_aquisicao > 9999999999.99))) {
    throw new Error('Fornecedor aceita até 200 caracteres, pedido 80, fatura 100 e preço deve ser não negativo com até duas casas decimais.');
  }
  if (records.length < 1 || records.length > 500) throw new Error('O arquivo deve conter de 1 a 500 exemplares.');
  const seen = new Set<string>();
  for (const record of records) {
    const key = record.codigo;
    if (seen.has(key)) throw new Error(`Códigos de exemplar repetidos no arquivo; duplicado na linha ${record.linha}.`);
    seen.add(key);
  }
  return records;
}
