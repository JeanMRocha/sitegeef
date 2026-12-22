export function escapeBibliotecaCsvCell(value: unknown) {
  const raw = String(value ?? '');
  const safe = /^[\t\r=+\-@]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function serializeBibliotecaCsv(rows: unknown[][]) {
  return `\uFEFF${rows.map((row) => row.map(escapeBibliotecaCsvCell).join(',')).join('\r\n')}`;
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

export function validateBibliotecaImportCsv(input: string) {
  const rows = parseBibliotecaCsv(input);
  const headers = rows.shift()?.map((header) => header.trim().toLowerCase()) ?? [];
  if (!BIBLIOTECA_IMPORT_HEADERS.every((header) => headers.includes(header))) {
    throw new Error(`Cabeçalho inválido. Use as colunas: ${BIBLIOTECA_IMPORT_HEADERS.join(', ')}.`);
  }
  const positions = Object.fromEntries(headers.map((header, index) => [header, index]));
  const records = rows.filter((values) => values.some((value) => value.trim())).map((values, index) => {
    const get = (key: typeof BIBLIOTECA_IMPORT_HEADERS[number]) => values[positions[key]]?.trim() ?? '';
    const titulo = get('titulo');
    if (!titulo) throw new Error(`Linha ${index + 2}: título obrigatório.`);
    return { titulo, autor: get('autores'), editora: get('editora'), isbn: get('isbn'), categoria: get('assunto'), sinopse: get('sinopse'), publico: get('publico'), linha: index + 2 };
  });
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

export function validateExemplarImportCsv(input: string) {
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
    if (!['disponivel', 'danificado', 'perdido'].includes(situacao)) {
      throw new Error(`Linha ${index + 2}: situação "${situacao}" exige vínculo de circulação e não pode ser importada como exemplar isolado.`);
    }
    return { codigo, titulo, autor: get('autor'), isbn: get('isbn'), situacao, conservacao: get('conservacao'), localizacao: get('localizacao'), origem: get('origem') || 'acervo', linha: index + 2 };
  });
  if (records.length < 1 || records.length > 500) throw new Error('O arquivo deve conter de 1 a 500 exemplares.');
  const seen = new Set<string>();
  for (const record of records) {
    const key = record.codigo;
    if (seen.has(key)) throw new Error(`Códigos de exemplar repetidos no arquivo; duplicado na linha ${record.linha}.`);
    seen.add(key);
  }
  return records;
}
