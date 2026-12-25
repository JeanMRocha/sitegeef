import { XMLParser, XMLValidator } from "fast-xml-parser";
import marc8 from "marc8";

const SRU_ENDPOINT = "https://lx2.loc.gov/sru/lcdb?";
const RESPONSE_LIMIT_BYTES = 1_000_000;
const RESULT_LIMIT = 10;
const ISO2709_RECORD_LIMIT = 10_000;

export type RemoteCatalogRecord = {
  id: string;
  title: string;
  author: string;
  publisher: string;
  isbn: string;
  edition: string;
  year: string;
  place: string;
  physicalDescription: string;
  classification: string;
  callNumber: string;
  authors?: Array<{ name: string; role: "autor" | "organizador" | "tradutor" | "ilustrador" | "editor" }>;
  subjects?: string[];
  coverAvailable?: boolean;
  digitalFiles?: Array<{ title: string; mimeType: string }>;
};

type XmlObject = Record<string, unknown>;

function asObject(value: unknown): XmlObject | null {
  return value && typeof value === "object" ? value as XmlObject : null;
}

function asArray<T>(value: T | T[] | null | undefined): T[] {
  if (value == null) return [];
  return Array.isArray(value) ? value : [value];
}

function textOf(value: unknown) {
  if (typeof value === "string") return value.trim();
  const object = asObject(value);
  return typeof object?.["#text"] === "string" ? object["#text"].trim() : "";
}

function fieldValues(record: XmlObject, tag: string, code: string) {
  return asArray(record.datafield as XmlObject[] | XmlObject | undefined)
    .filter((field) => field["@_tag"] === tag)
    .flatMap((field) => asArray(field.subfield as XmlObject[] | XmlObject | undefined))
    .filter((subfield) => subfield["@_code"] === code)
    .map(textOf)
    .filter(Boolean);
}

function firstField(record: XmlObject, candidates: Array<[string, string]>) {
  for (const [tag, code] of candidates) {
    const value = fieldValues(record, tag, code)[0];
    if (value) return value;
  }
  return "";
}

function controlField(record: XmlObject, tag: string) {
  const control = asArray(record.controlfield as XmlObject[] | XmlObject | undefined)
    .find((field) => field["@_tag"] === tag);
  return textOf(control);
}

function allAuthorEntries(record: XmlObject) {
  const tags = new Set(["100", "110", "111", "700", "710", "711"]);
  const fields = asArray(record.datafield as XmlObject[] | XmlObject | undefined).filter((field) => tags.has(String(field["@_tag"])));
  const roleFor = (value: string): "autor" | "organizador" | "tradutor" | "ilustrador" | "editor" => {
    const role = value.toLowerCase().replace(/[^a-z]/g, "");
    if (["org", "organizer", "organiser", "organizador", "organizadora"].includes(role)) return "organizador";
    if (["trl", "translator", "translate", "tradutor", "tradutora"].includes(role)) return "tradutor";
    if (["ill", "illustrator", "ilustrador", "ilustradora"].includes(role)) return "ilustrador";
    if (["edt", "editor", "edtr", "editora"].includes(role)) return "editor";
    return "autor";
  };
  const authors = fields.map((field) => {
    const subfields = asArray(field.subfield as XmlObject[] | XmlObject | undefined);
    const value = (code: string) => subfields.filter((item) => item["@_code"] === code).map(textOf).find(Boolean) ?? "";
    const name = [value("a"), value("d")].filter(Boolean).join(" ").slice(0, 200);
    const role = field["@_tag"] === "100" || field["@_tag"] === "110" || field["@_tag"] === "111"
      ? "autor" as const
      : roleFor(value("e") || value("4"));
    return name ? { name, role } : null;
  }).filter((author): author is { name: string; role: "autor" | "organizador" | "tradutor" | "ilustrador" | "editor" } => Boolean(author)).slice(0, 20);
  const seen = new Set<string>();
  return authors.filter((author) => {
    const key = `${author.name.toLowerCase()}|${author.role}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function allSubjectEntries(record: XmlObject) {
  const tags = new Set(["600", "610", "611", "630", "648", "650", "651", "653"]);
  const values = asArray(record.datafield as XmlObject[] | XmlObject | undefined)
    .filter((field) => tags.has(String(field["@_tag"])))
    .flatMap((field) => asArray(field.subfield as XmlObject[] | XmlObject | undefined))
    .filter((subfield) => subfield["@_code"] === "a")
    .map(textOf)
    .map((value) => value.replace(/[\\/;:,]+$/, "").slice(0, 160))
    .filter(Boolean);
  return values.filter((value, index) => values.findIndex((candidate) => candidate.toLowerCase() === value.toLowerCase()) === index).slice(0, 50);
}

function safeYear(value: string) {
  const match = value.match(/(?:1[0-9]{3}|20[0-9]{2}|2100)/);
  return match?.[0] ?? "";
}

function mapMarcRecord(raw: unknown): RemoteCatalogRecord | null {
  const record = asObject(raw);
  if (!record) return null;

  const title = [fieldValues(record, "245", "a")[0], fieldValues(record, "245", "b")[0]]
    .filter(Boolean)
    .join(" ")
    .replace(/[\s/;:]+$/, "")
    .slice(0, 240);
  if (!title) return null;

  const controlNumber = controlField(record, "001").slice(0, 80);
  const isbn = firstField(record, [["020", "a"]]).replace(/[\s\[\]]+/g, "").slice(0, 32);
  const authors = allAuthorEntries(record);
  const author = authors.find((entry) => entry.role === "autor")?.name ?? authors[0]?.name ?? "";
  const publisher = firstField(record, [["264", "b"], ["260", "b"]]).replace(/[\s/;:,]+$/, "").slice(0, 200);
  const publication = firstField(record, [["264", "c"], ["260", "c"]]);
  const place = firstField(record, [["264", "a"], ["260", "a"]]).replace(/[\s/;:,]+$/, "").slice(0, 160);
  const physicalDescription = [firstField(record, [["300", "a"]]), firstField(record, [["300", "c"]])]
    .filter(Boolean)
    .join("; ")
    .slice(0, 240);
  const callNumber = [firstField(record, [["050", "a"]]), firstField(record, [["050", "b"]])]
    .filter(Boolean)
    .join(" ")
    .slice(0, 120);

  return {
    id: controlNumber || `${title}:${isbn}`,
    title,
    author,
    publisher,
    isbn,
    edition: firstField(record, [["250", "a"]]).replace(/[\s/;:]+$/, "").slice(0, 80),
    year: safeYear(publication),
    place,
    physicalDescription,
    classification: firstField(record, [["082", "a"]]).slice(0, 80),
    callNumber,
    authors,
    subjects: allSubjectEntries(record),
  };
}

export function buildSruUrl(query: string) {
  const normalized = query.trim();
  if (normalized.length < 2 || normalized.length > 100) throw new Error("A busca precisa ter entre 2 e 100 caracteres.");
  const isbnDigits = normalized.replace(/[\s-]/g, "");
  const isIsbn = /^(?:\d{9}[\dXx]|\d{13})$/.test(isbnDigits);
  const field = isIsbn ? "bath.isbn" : "dc.title";
  const term = isIsbn ? isbnDigits.toUpperCase() : normalized;
  const escaped = term.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  const url = new URL(SRU_ENDPOINT);
  url.searchParams.set("version", "1.1");
  url.searchParams.set("operation", "searchRetrieve");
  url.searchParams.set("query", `${field}="${escaped}"`);
  url.searchParams.set("maximumRecords", String(RESULT_LIMIT));
  url.searchParams.set("recordSchema", "marcxml");
  return url;
}

export function parseSruResponse(xml: string): { total: number; records: RemoteCatalogRecord[] } {
  const parsed = parseXml(xml);
  const response = asObject(parsed.searchRetrieveResponse);
  if (!response) throw new Error("A fonte remota não retornou uma resposta SRU.");
  const diagnostic = asObject(response.diagnostics);
  if (diagnostic) throw new Error("A fonte remota não conseguiu concluir a busca.");

  const total = Number.parseInt(textOf(response.numberOfRecords), 10);
  const recordsNode = asObject(response.records);
  const rawRecords = asArray(recordsNode?.record as XmlObject[] | XmlObject | undefined);
  const records = rawRecords
    .slice(0, RESULT_LIMIT)
    .map((result) => {
      const recordData = asObject(result.recordData);
      const marcRecords = asArray(recordData?.record as XmlObject[] | XmlObject | undefined);
      return mapMarcRecord(marcRecords[0]);
    })
    .filter((record): record is RemoteCatalogRecord => Boolean(record));

  return { total: Number.isFinite(total) ? total : records.length, records };
}

function parseXml(xml: string) {
  if (!xml || xml.length > RESPONSE_LIMIT_BYTES || /<!DOCTYPE/i.test(xml) || XMLValidator.validate(xml) !== true) {
    throw new Error("A resposta XML inválida ou fora dos limites permitidos.");
  }
  return new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "@_",
    removeNSPrefix: true,
    parseTagValue: false,
    isArray: (tagName) => ["record", "datafield", "subfield", "controlfield"].includes(tagName),
  }).parse(xml) as XmlObject;
}

export function parseMarcXmlFile(xml: string, recordLimit = RESULT_LIMIT) {
  const parsed = parseXml(xml);
  const documentRoot = Object.entries(parsed).find(([key]) => !key.startsWith("?"))?.[1];
  const root = asObject(documentRoot);
  const rawRecords = Array.isArray(documentRoot)
    ? documentRoot as XmlObject[]
    : asArray(root?.record as XmlObject[] | XmlObject | undefined);
  const records = rawRecords.slice(0, recordLimit).map(mapMarcRecord)
    .filter((record): record is RemoteCatalogRecord => Boolean(record));
  if (!records.length) throw new Error("O MARCXML não contém registros bibliográficos reconhecidos.");
  return { total: rawRecords.length, records };
}

function decodeIso2709Text(bytes: Uint8Array, utf8: boolean) {
  if (utf8) return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  return marc8(Buffer.from(bytes).toString("latin1"), { normalization: "NFC" });
}

function readIso2709Record(bytes: Uint8Array): XmlObject {
  if (bytes.length < 26 || bytes[bytes.length - 1] !== 0x1d) {
    throw new Error("Registro ISO 2709 incompleto ou sem terminador.");
  }
  const leader = new TextDecoder("ascii", { fatal: true }).decode(bytes.subarray(0, 24));
  const declaredLength = Number(leader.slice(0, 5));
  const baseAddress = Number(leader.slice(12, 17));
  if (!/^\d{5}/.test(leader) || declaredLength !== bytes.length || !/^\d{5}$/.test(leader.slice(12, 17))) {
    throw new Error("Líder ISO 2709 inválido ou tamanho inconsistente.");
  }
  if (baseAddress < 25 || baseAddress >= bytes.length - 1 || bytes[baseAddress - 1] !== 0x1e) {
    throw new Error("Diretório ISO 2709 fora dos limites do registro.");
  }
  if (leader[9] !== "a" && leader[9] !== " ") {
    throw new Error("O registro ISO 2709 usa uma codificação não reconhecida.");
  }
  const directoryLength = baseAddress - 25;
  if (directoryLength % 12 !== 0) throw new Error("Diretório ISO 2709 malformado.");
  if (bytes.subarray(0, 24).some((byte) => byte < 0x20 || byte > 0x7e)) {
    throw new Error("O líder ISO 2709 contém caracteres inválidos.");
  }

  const utf8 = leader[9] === "a";
  const controlfield: XmlObject[] = [];
  const datafield: XmlObject[] = [];
  let previousEnd = 0;
  for (let offset = 24; offset < baseAddress - 1; offset += 12) {
    const tag = new TextDecoder("ascii", { fatal: true }).decode(bytes.subarray(offset, offset + 3));
    const length = Number(new TextDecoder("ascii", { fatal: true }).decode(bytes.subarray(offset + 3, offset + 7)));
    const start = Number(new TextDecoder("ascii", { fatal: true }).decode(bytes.subarray(offset + 7, offset + 12)));
    const fieldStart = baseAddress + start;
    const fieldEnd = fieldStart + length;
    if (!/^\d{3}$/.test(tag) || !Number.isInteger(length) || length < 1 || !Number.isInteger(start) ||
        start !== previousEnd || fieldEnd > bytes.length - 1 || bytes[fieldEnd - 1] !== 0x1e) {
      throw new Error("Campo inválido no diretório ISO 2709.");
    }
    previousEnd = start + length;
    const raw = bytes.subarray(fieldStart, fieldEnd - 1);
    if (/^00[0-9]$/.test(tag)) {
      controlfield.push({ "@_tag": tag, "#text": decodeIso2709Text(raw, utf8) });
      continue;
    }
    if (raw.length < 2) throw new Error("Campo de dados sem indicadores ISO 2709.");
    const indicators = new TextDecoder("ascii", { fatal: true }).decode(raw.subarray(0, 2));
    const subfield: XmlObject[] = [];
    let cursor = 2;
    while (cursor < raw.length) {
      if (raw[cursor] !== 0x1f || cursor + 1 >= raw.length) throw new Error("Subcampo MARC malformado.");
      const code = String.fromCharCode(raw[cursor + 1]);
      if (!/^[0-9A-Za-z]$/.test(code)) throw new Error("Código de subcampo MARC inválido.");
      const next = raw.indexOf(0x1f, cursor + 2);
      const end = next < 0 ? raw.length : next;
      subfield.push({ "@_code": code, "#text": decodeIso2709Text(raw.subarray(cursor + 2, end), utf8) });
      cursor = end;
    }
    datafield.push({ "@_tag": tag, "@_ind1": indicators[0], "@_ind2": indicators[1], subfield });
  }
  if (previousEnd !== bytes.length - baseAddress - 1) throw new Error("Diretório ISO 2709 não cobre todos os campos do registro.");

  return { leader, controlfield, datafield };
}

export function parseIso2709File(bytes: Uint8Array, recordLimit = RESULT_LIMIT) {
  const rawRecords: XmlObject[] = [];
  let offset = 0;
  while (offset < bytes.length) {
    while (offset < bytes.length && [0x09, 0x0a, 0x0d, 0x20].includes(bytes[offset])) offset += 1;
    if (offset >= bytes.length) break;
    if (rawRecords.length >= ISO2709_RECORD_LIMIT) throw new Error("O arquivo ISO 2709 ultrapassa o limite de 10.000 registros.");
    if (offset + 5 > bytes.length) throw new Error("O arquivo ISO 2709 termina antes do líder do próximo registro.");
    const lengthText = new TextDecoder("ascii", { fatal: true }).decode(bytes.subarray(offset, offset + 5));
    const length = Number(lengthText);
    if (!/^\d{5}$/.test(lengthText) || length < 26 || offset + length > bytes.length) {
      throw new Error("O arquivo ISO 2709 contém um tamanho de registro inválido.");
    }
    rawRecords.push(readIso2709Record(bytes.subarray(offset, offset + length)));
    offset += length;
  }
  if (!rawRecords.length) throw new Error("O arquivo não contém registros ISO 2709.");
  const records = rawRecords.slice(0, recordLimit).map(mapMarcRecord)
    .filter((record): record is RemoteCatalogRecord => Boolean(record));
  if (!records.length) throw new Error("O arquivo ISO 2709 não contém registros bibliográficos com título.");
  return { total: rawRecords.length, records };
}

export function parseBibliographicImportFile(bytes: Uint8Array, recordLimit = RESULT_LIMIT) {
  let offset = 0;
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) offset = 3;
  while (offset < bytes.length && [0x09, 0x0a, 0x0d, 0x20].includes(bytes[offset])) offset += 1;
  if (bytes[offset] === 0x3c) {
    const xml = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return { format: "marcxml" as const, ...parseMarcXmlFile(xml, recordLimit) };
  }
  return { format: "iso2709" as const, ...parseIso2709File(bytes, recordLimit) };
}

async function readLimitedBody(response: Response) {
  if (!response.body) throw new Error("A fonte remota retornou uma resposta vazia.");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > RESPONSE_LIMIT_BYTES) {
        await reader.cancel();
        throw new Error("A resposta do catálogo remoto ultrapassou o limite permitido.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(body);
}

export async function searchRemoteCatalog(query: string, fetcher: typeof fetch = fetch) {
  const url = buildSruUrl(query);
  const response = await fetcher(url, {
    headers: { accept: "application/marcxml+xml, application/xml, text/xml" },
    redirect: "manual",
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok || response.status >= 300) throw new Error("O catálogo da Library of Congress está indisponível no momento.");
  const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";
  if (!contentType.includes("xml")) throw new Error("A fonte remota retornou um formato inesperado.");
  return parseSruResponse(await readLimitedBody(response));
}
