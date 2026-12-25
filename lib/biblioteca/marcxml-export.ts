export type MarcXmlExportAuthor = { nome: string; papel?: string; ordem?: number };
export type MarcXmlExportBook = {
  id: string;
  titulo: string;
  autor?: string | null;
  editora?: string | null;
  isbn?: string | null;
  edicao?: string | null;
  ano_publicacao?: number | null;
  local_publicacao?: string | null;
  descricao_fisica?: string | null;
  classificacao?: string | null;
  numero_chamada?: string | null;
  serie?: string | null;
  autores?: MarcXmlExportAuthor[];
  assuntos?: string[];
};

const MARC_NS = "http://www.loc.gov/MARC21/slim";
const encoder = new TextEncoder();

type Marc21Field =
  | { tag: string; control: string }
  | { tag: string; ind1: string; ind2: string; subfields: Array<{ code: string; value: string }> };

function plainText(value: unknown) {
  return String(value ?? "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\uFFFE\uFFFF]/g, "")
    .trim();
}

function xmlText(value: unknown) {
  return plainText(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function controlField(tag: string, value: unknown): Marc21Field | null {
  const control = plainText(value);
  return control ? { tag, control } : null;
}

function dataField(tag: string, values: Array<[string, unknown]>, ind1 = " ", ind2 = " "): Marc21Field | null {
  const subfields = values
    .map(([code, value]) => ({ code, value: plainText(value) }))
    .filter((subfield) => Boolean(subfield.value));
  return subfields.length ? { tag, ind1, ind2, subfields } : null;
}

function mapBookFields(book: MarcXmlExportBook): Marc21Field[] {
  const fields: Array<Marc21Field | null> = [
    controlField("001", book.id),
    controlField("003", "GEEF"),
  ];
  if (book.isbn) fields.push(dataField("020", [["a", book.isbn]]));

  const authors = [...(book.autores ?? [])].filter((author) => author.nome?.trim()).sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0));
  if (!authors.length && book.autor?.trim()) authors.push({ nome: book.autor, papel: "autor" });
  const mainAuthorIndex = authors.findIndex((author) => (author.papel ?? "autor") === "autor");
  const roleTerms: Record<string, string> = {
    organizador: "editor",
    tradutor: "translator",
    ilustrador: "illustrator",
    editor: "editor",
  };
  authors.forEach((author, index) => {
    const isMain = index === mainAuthorIndex;
    const relator = roleTerms[author.papel ?? ""];
    fields.push(dataField(isMain ? "100" : "700", [["a", author.nome], ...(!isMain && relator ? [["e", relator] as [string, unknown]] : [])], isMain ? "1" : " ", " "));
  });

  fields.push(dataField("245", [["a", book.titulo]], mainAuthorIndex >= 0 ? "1" : "0", "0"));
  fields.push(dataField("250", [["a", book.edicao]]));
  fields.push(dataField("264", [["a", book.local_publicacao], ["b", book.editora], ["c", book.ano_publicacao]], " ", "1"));
  fields.push(dataField("300", [["a", book.descricao_fisica]]));
  fields.push(dataField("490", [["a", book.serie]]));
  fields.push(dataField("084", [["a", book.classificacao], ["2", "GEEF"]]));
  fields.push(dataField("090", [["a", book.numero_chamada]]));
  for (const subject of [...new Set(book.assuntos ?? [])]) fields.push(dataField("650", [["a", subject]], " ", "4"));

  return fields.filter((field): field is Marc21Field => Boolean(field));
}

function xmlField(field: Marc21Field) {
  if ("control" in field) return `<controlfield tag="${field.tag}">${xmlText(field.control)}</controlfield>`;
  const subfields = field.subfields.map(({ code, value }) => `<subfield code="${code}">${xmlText(value)}</subfield>`).join("");
  return `<datafield tag="${field.tag}" ind1="${field.ind1}" ind2="${field.ind2}">${subfields}</datafield>`;
}

function serializeMarc21Record(fields: Marc21Field[]) {
  const variableFields = fields.map((field) => {
    const content = "control" in field
      ? encoder.encode(field.control)
      : encoder.encode(`${field.ind1}${field.ind2}${field.subfields.map(({ code, value }) => `\x1f${code}${value}`).join("")}`);
    if (content.length + 1 > 9_999) throw new Error("Um campo ultrapassou o limite de 9.999 bytes do formato ISO 2709.");
    return { tag: field.tag, content };
  });
  const directory = variableFields.map((field, index) => {
    const start = variableFields.slice(0, index).reduce((total, previous) => total + previous.content.length + 1, 0);
    if (start > 99_999) throw new Error("O diretório ultrapassou o limite do formato ISO 2709.");
    return `${field.tag}${String(field.content.length + 1).padStart(4, "0")}${String(start).padStart(5, "0")}`;
  }).join("");
  const directoryBytes = encoder.encode(`${directory}\x1e`);
  const baseAddress = 24 + directoryBytes.length;
  const dataLength = variableFields.reduce((total, field) => total + field.content.length + 1, 0);
  const recordLength = baseAddress + dataLength + 1;
  if (baseAddress > 99_999 || recordLength > 99_999) throw new Error("Um registro ultrapassou o limite de 99.999 bytes do formato ISO 2709.");

  const leader = [..."00000nam a2200000 i 4500"];
  for (let index = 0; index < 5; index += 1) leader[index] = String(Math.floor(recordLength / (10 ** (4 - index))) % 10);
  for (let index = 0; index < 5; index += 1) leader[12 + index] = String(Math.floor(baseAddress / (10 ** (4 - index))) % 10);
  const chunks = [encoder.encode(leader.join("")), directoryBytes, ...variableFields.flatMap((field) => [field.content, Uint8Array.of(0x1e)]), Uint8Array.of(0x1d)];
  const record = new Uint8Array(recordLength);
  let offset = 0;
  for (const chunk of chunks) {
    record.set(chunk, offset);
    offset += chunk.length;
  }
  return record;
}

export function serializeBibliotecaMarcXml(books: MarcXmlExportBook[]) {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<collection xmlns="${MARC_NS}">${books.map((book) => `<record><leader>00000nam a2200000 i 4500</leader>${mapBookFields(book).map(xmlField).join("")}</record>`).join("")}</collection>`;
}

export function serializeBibliotecaMarcBinary(books: MarcXmlExportBook[]) {
  const records = books.map((book) => serializeMarc21Record(mapBookFields(book)));
  const size = records.reduce((total, record) => total + record.length, 0);
  const output = new Uint8Array(size);
  let offset = 0;
  for (const record of records) {
    output.set(record, offset);
    offset += record.length;
  }
  return output;
}
