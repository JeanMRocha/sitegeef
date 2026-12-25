import { lookup } from "node:dns/promises";
import https from "node:https";
import ipaddr from "ipaddr.js";
import { XMLParser, XMLValidator } from "fast-xml-parser";

const RESPONSE_LIMIT_BYTES = 1_000_000;
const REQUEST_TIMEOUT_MS = 8_000;
const RESULT_LIMIT = 10;

export type SlimsP2pRecord = {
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
  coverAvailable: boolean;
  digitalFiles: Array<{ title: string; mimeType: string }>;
};

type XmlObject = Record<string, unknown>;

function object(value: unknown): XmlObject | null {
  return value && typeof value === "object" ? value as XmlObject : null;
}

function array<T>(value: T | T[] | null | undefined): T[] {
  return value == null ? [] : Array.isArray(value) ? value : [value];
}

function text(value: unknown): string {
  if (typeof value === "string") return value.trim();
  const node = object(value);
  return typeof node?.["#text"] === "string" ? (node["#text"] as string).trim() : "";
}

function firstText(value: unknown): string {
  return array(value).map(text).find(Boolean) ?? "";
}

export function isPublicSlimsP2pAddress(address: string) {
  if (!ipaddr.isValid(address)) return false;
  let parsed = ipaddr.parse(address);
  if (parsed.kind() === "ipv6") {
    const ipv6 = parsed as ipaddr.IPv6;
    if (ipv6.isIPv4MappedAddress()) parsed = ipv6.toIPv4Address();
  }
  return parsed.range() === "unicast";
}

export async function validateSlimsP2pDestination(baseUrl: string) {
  const url = new URL(normalizeSlimsP2pBaseUrl(baseUrl));
  const addresses = await lookup(url.hostname, { all: true, verbatim: true });
  if (!addresses.length || addresses.some(({ address }) => !isPublicSlimsP2pAddress(address))) {
    throw new Error("O endereço informado não resolve exclusivamente para IPs públicos.");
  }
  return url.toString().replace(/\/$/, "");
}

export function normalizeSlimsP2pBaseUrl(input: string): string {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    throw new Error("Informe o endereço HTTPS base do servidor SLiMS.");
  }
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash || (url.port && url.port !== "443")) {
    throw new Error("A fonte P2P deve usar HTTPS público na porta 443, sem credenciais, consulta ou fragmento.");
  }
  if (!url.hostname || url.hostname === "localhost" || !url.hostname.includes(".")) {
    throw new Error("Informe um nome DNS público completo para a fonte P2P.");
  }
  const segments = url.pathname.split("/").filter(Boolean);
  if (segments.some((segment) => segment === "." || segment === ".." || /[\\\u0000-\u001f]/.test(segment))) {
    throw new Error("O caminho base da fonte P2P é inválido.");
  }
  url.pathname = segments.length ? `/${segments.join("/")}` : "";
  url.search = "";
  url.hash = "";
  return url.toString().replace(/\/$/, "");
}

export function buildSlimsP2pSearchUrl(baseUrl: string, query: string, field: "keywords" | "title" | "author" | "isbn" = "keywords") {
  const base = normalizeSlimsP2pBaseUrl(baseUrl);
  const term = query.trim();
  if (term.length < 2 || term.length > 100) throw new Error("A busca precisa ter entre 2 e 100 caracteres.");
  if (field === "isbn" && !/^(?:\d{9}[\dXx]|\d{13})$/.test(term.replace(/[\s-]/g, ""))) {
    throw new Error("Informe um ISBN válido para pesquisar por ISBN.");
  }
  const url = new URL(`${base}/index.php`);
  url.searchParams.set("resultXML", "true");
  url.searchParams.set("search", "Search");
  url.searchParams.set("page", "1");
  url.searchParams.set(field, field === "isbn" ? term.replace(/[\s-]/g, "") : term);
  return url;
}

export function parseSlimsP2pResults(xml: string): { total: number; records: SlimsP2pRecord[] } {
  if (!xml || Buffer.byteLength(xml, "utf8") > RESPONSE_LIMIT_BYTES || /<!DOCTYPE|<!ENTITY/i.test(xml) || XMLValidator.validate(xml) !== true) {
    throw new Error("A fonte P2P retornou XML inválido ou acima do limite permitido.");
  }
  const parsed = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "@_",
    removeNSPrefix: true,
    parseTagValue: false,
    isArray: (name) => ["mods", "name", "namePart", "role", "identifier", "publisher", "dateIssued", "placeTerm", "physicalDescription", "classification", "classificationItem", "note", "topic", "genre", "digital_item"].includes(name),
  }).parse(xml) as XmlObject;
  const collection = object(parsed.modsCollection);
  if (!collection) throw new Error("A fonte P2P não retornou uma coleção MODS reconhecida.");
  const info = object(collection.resultInfo);
  const rawTotal = Number.parseInt(firstText(info?.modsResultNum), 10);
  const records = array(collection.mods as XmlObject | XmlObject[] | undefined).slice(0, RESULT_LIMIT).flatMap((raw) => {
    const record = object(raw);
    if (!record || typeof record["@_ID"] !== "string" || !/^\d{1,16}$/.test(record["@_ID"] as string)) return [];
    const titleInfo = object(record.titleInfo);
    const origin = object(record.originInfo);
    const names = array(record.name as XmlObject | XmlObject[] | undefined);
    const author = names.map((name) => {
      const role = array(object(name)?.role as XmlObject | XmlObject[] | undefined).map((item) => text(object(item)?.roleTerm)).join(" ").toLowerCase();
      const parts = array(object(name)?.namePart as unknown).map(text).filter(Boolean);
      return { role, value: parts.join(" ") };
    }).find((item) => item.value && (!item.role || /author|creator|aut/.test(item.role)))?.value ?? "";
    const identifiers = array(record.identifier as XmlObject | XmlObject[] | undefined);
    const isbn = identifiers.find((item) => object(item)?.["@_type"] === "isbn");
    const physical = object(array(record.physicalDescription as XmlObject | XmlObject[] | undefined)[0]);
    const slims = object(record.slims) ?? record;
    const digitals = object(slims.digitals);
    const digitalFiles = array(digitals?.digital_item as XmlObject | XmlObject[] | undefined)
      .slice(0, 20)
      .flatMap((item, index) => {
        const entry = object(item);
        const title = (text(item) || `Arquivo digital ${index + 1}`).replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, 180);
        if (!entry || !title) return [];
        return [{ title, mimeType: String(entry["@_mimetype"] ?? "").replace(/[\u0000-\u001f\u007f]/g, "").slice(0, 120) }];
      });
    const classification = firstText(record.classification);
    const title = firstText(titleInfo?.title).slice(0, 240);
    if (!title) return [];
    const date = firstText(origin?.dateIssued);
    const year = date.match(/(?:1\d{3}|20\d{2}|2100)/)?.[0] ?? "";
    return [{
      id: record["@_ID"] as string,
      title,
      author: author.slice(0, 200),
      publisher: firstText(origin?.publisher).slice(0, 200),
      isbn: text(isbn).slice(0, 32),
      edition: firstText(origin?.edition).slice(0, 80),
      year,
      place: firstText(object(origin?.place)?.placeTerm).slice(0, 160),
      physicalDescription: firstText(physical?.extent).slice(0, 240),
      classification: classification.slice(0, 80),
      callNumber: firstText(record.classificationItem).slice(0, 120),
      coverAvailable: Boolean(text(slims.image)),
      digitalFiles,
    } satisfies SlimsP2pRecord];
  });
  return { total: Number.isFinite(rawTotal) ? Math.max(0, rawTotal) : records.length, records };
}

async function requestPinned(url: URL): Promise<string> {
  const addresses = await lookup(url.hostname, { all: true, verbatim: true });
  if (!addresses.length || addresses.some(({ address }) => !isPublicSlimsP2pAddress(address))) {
    throw new Error("A fonte P2P resolve para um endereço de rede não público.");
  }
  const selected = addresses[0];
  return new Promise((resolve, reject) => {
    const request = https.request(url, {
      method: "GET",
      headers: { accept: "application/xml,text/xml;q=0.9", "accept-encoding": "identity", "user-agent": "GEEF-Biblioteca-P2P/1.0" },
      lookup: ((_hostname: string, _options: unknown, callback: (error: NodeJS.ErrnoException | null, address: string, family: number) => void) => callback(null, selected.address, selected.family)) as never,
      servername: url.hostname,
      timeout: REQUEST_TIMEOUT_MS,
    }, (response) => {
      if ((response.statusCode ?? 500) < 200 || (response.statusCode ?? 500) >= 300) {
        response.resume();
        reject(new Error("A fonte P2P respondeu com erro HTTP."));
        return;
      }
      let body = "";
      let size = 0;
      response.setEncoding("utf8");
      response.on("data", (chunk: string) => {
        size += Buffer.byteLength(chunk, "utf8");
        if (size > RESPONSE_LIMIT_BYTES) {
          request.destroy(new Error("A resposta da fonte P2P excedeu o limite permitido."));
          return;
        }
        body += chunk;
      });
      response.on("end", () => resolve(body));
    });
    request.on("timeout", () => request.destroy(new Error("A consulta P2P excedeu o tempo limite.")));
    request.on("error", () => reject(new Error("Não foi possível consultar a fonte P2P.")));
    request.end();
  });
}

export async function searchSlimsP2p(baseUrl: string, query: string, field: "keywords" | "title" | "author" | "isbn" = "keywords") {
  const url = buildSlimsP2pSearchUrl(baseUrl, query, field);
  const xml = await requestPinned(url);
  return parseSlimsP2pResults(xml);
}
