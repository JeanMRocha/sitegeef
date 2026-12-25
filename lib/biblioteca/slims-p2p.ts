import { createHash } from "node:crypto";
import type { PublicLibraryBook } from "@/lib/biblioteca/public-biblioteca";

const MODS_NS = "http://www.loc.gov/mods/v3";
const SLIMS_NS = "http://slims.web.id";
const RESULT_LIMIT = 20;
const FIELD_LIMIT = 500;
const SUBJECT_LIMIT = 20;

export function slimsP2pId(catalogId: string) {
  const digest = createHash("sha256").update(catalogId).digest("hex").slice(0, 13);
  return BigInt(`0x${digest}`).toString(10);
}

function xmlText(value: unknown) {
  return String(value ?? "").slice(0, FIELD_LIMIT)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function field(name: string, value: unknown) {
  const text = xmlText(value);
  return text ? `<${name}>${text}</${name}>` : "";
}

function serializeRecord(book: PublicLibraryBook) {
  const catalog = book.livro[0];
  const title = field("title", book.titulo);
  const author = book.autor ? `<name type="personal"><namePart>${xmlText(book.autor)}</namePart><role><roleTerm type="text">Primary Author</roleTerm></role></name>` : "";
  const isbn = catalog?.isbn ? `<identifier type="isbn">${xmlText(catalog.isbn)}</identifier>` : "";
  const subjects = book.assuntos.slice(0, SUBJECT_LIMIT).map((subject) => `<subject>${field("topic", subject.nome)}</subject>`).join("");
  const language = catalog?.idioma ? `<language><languageTerm type="text">${xmlText(catalog.idioma)}</languageTerm></language>` : "";
  return `<mods ID="${slimsP2pId(book.id)}"><titleInfo>${title}</titleInfo>${author}${isbn}` +
    `<originInfo>${field("place", catalog?.local_publicacao)}${field("publisher", book.editora)}${field("dateIssued", catalog?.ano_publicacao)}${field("edition", catalog?.edicao)}</originInfo>` +
    `<physicalDescription>${field("extent", catalog?.descricao_fisica)}</physicalDescription>${language}` +
    `${field("classification", catalog?.classificacao)}${subjects}<location>${field("physicalLocation", "Biblioteca GEEF")}${field("shelfLocator", catalog?.numero_chamada)}</location></mods>`;
}

function serializeCollection(books: PublicLibraryBook[], total: number, page: number) {
  const ids = books.map((book) => slimsP2pId(book.id));
  if (new Set(ids).size !== ids.length) throw new Error("Colisão no identificador P2P do catálogo.");
  return `<?xml version="1.0" encoding="UTF-8"?>` +
    `<modsCollection xmlns="${MODS_NS}" xmlns:slims="${SLIMS_NS}">` +
    `<slims:resultInfo><slims:modsResultNum>${total}</slims:modsResultNum><slims:modsResultPage>${page}</slims:modsResultPage><slims:modsResultShowed>${books.length}</slims:modsResultShowed></slims:resultInfo>` +
    `${books.map(serializeRecord).join("")}</modsCollection>`;
}

export function serializeSlimsP2pResults(books: PublicLibraryBook[], total: number, page: number) {
  return serializeCollection(books.slice(0, RESULT_LIMIT), total, page);
}

export function serializeSlimsP2pDetail(book: PublicLibraryBook) {
  return serializeCollection([book], 1, 1);
}

export function findSlimsP2pBook(books: PublicLibraryBook[], numericId: string) {
  const matches = books.filter((book) => slimsP2pId(book.id) === numericId);
  return matches.length === 1 ? matches[0] : null;
}

export const SLIMS_P2P_RESULT_LIMIT = RESULT_LIMIT;
