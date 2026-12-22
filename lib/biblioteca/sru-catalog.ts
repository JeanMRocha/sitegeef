import { XMLParser, XMLValidator } from "fast-xml-parser";

const SRU_ENDPOINT = "https://lx2.loc.gov/sru/lcdb?";
const RESPONSE_LIMIT_BYTES = 1_000_000;
const RESULT_LIMIT = 10;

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
  const author = [firstField(record, [["100", "a"], ["110", "a"], ["111", "a"]]), firstField(record, [["100", "d"]])]
    .filter(Boolean)
    .join(" ")
    .slice(0, 200);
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

export function parseMarcXmlFile(xml: string) {
  const parsed = parseXml(xml);
  const documentRoot = Object.entries(parsed).find(([key]) => !key.startsWith("?"))?.[1];
  const root = asObject(documentRoot);
  const rawRecords = Array.isArray(documentRoot)
    ? documentRoot as XmlObject[]
    : asArray(root?.record as XmlObject[] | XmlObject | undefined);
  const records = rawRecords.slice(0, RESULT_LIMIT).map(mapMarcRecord)
    .filter((record): record is RemoteCatalogRecord => Boolean(record));
  if (!records.length) throw new Error("O MARCXML não contém registros bibliográficos reconhecidos.");
  return { total: rawRecords.length, records };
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
