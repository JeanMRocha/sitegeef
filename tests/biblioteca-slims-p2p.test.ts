import { beforeEach, describe, expect, it, vi } from "vitest";
import { XMLParser, XMLValidator } from "fast-xml-parser";

const { getPublicLibraryBookBySlimsP2pId, listPublicLibraryBooksPage } = vi.hoisted(() => ({ getPublicLibraryBookBySlimsP2pId: vi.fn(), listPublicLibraryBooksPage: vi.fn() }));
vi.mock("@/lib/biblioteca/public-biblioteca", () => ({ getPublicLibraryBookBySlimsP2pId, listPublicLibraryBooksPage }));

import { GET } from "@/app/index.php/route";
import { findSlimsP2pBook, slimsP2pId, serializeSlimsP2pDetail, serializeSlimsP2pResults } from "@/lib/biblioteca/slims-p2p";
import type { PublicLibraryBook } from "@/lib/biblioteca/public-biblioteca";

const book = {
  id: "11111111-2222-4333-8444-555555555555",
  titulo: "Ação & memória <local>",
  autor: "Autora GEEF",
  editora: "Editora GEEF",
  categoria: "Livro",
  sinopse: "Descrição reservada para o catálogo público.",
  capa_url: null,
  publico: "adultos",
  livro: [{ isbn: "9780000000000", idioma: "Português", serie: null, edicao: "2ª edição", ano_publicacao: 2026, descricao_fisica: "120 páginas", local_publicacao: "Recife", classificacao: "133.9", numero_chamada: "K18", atualizado_em: null }],
  exemplares: [{ id: "copy-secret", situacao: "emprestado" }],
  documentos_digitais: [{ id: "digital-secret", titulo: "Arquivo restrito", nome_arquivo: "restrito.pdf" }],
  assuntos: [{ id: "subject-1", nome: "História", principal: true }],
  marcadores: [],
  campos_personalizados: [],
} satisfies PublicLibraryBook;

function parse(xml: string) {
  expect(XMLValidator.validate(xml)).toBe(true);
  return new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@_", removeNSPrefix: true, parseTagValue: false }).parse(xml);
}

describe("compatibilidade pública SLiMS P2P", () => {
  beforeEach(() => vi.clearAllMocks());

  it("serve resultado MODS paginado com ID numérico estável e dados públicos", () => {
    const xml = serializeSlimsP2pResults([book], 21, 2);
    const parsed = parse(xml).modsCollection;
    const record = parsed.mods;
    expect(record["@_ID"]).toBe(slimsP2pId(book.id));
    expect(Number(record["@_ID"])).toBeGreaterThan(0);
    expect(parsed.resultInfo.modsResultNum).toBe("21");
    expect(parsed.resultInfo.modsResultPage).toBe("2");
    expect(record.titleInfo.title).toBe(book.titulo);
    expect(record.identifier).toMatchObject({ "@_type": "isbn", "#text": "9780000000000" });
    expect(xml).not.toContain("copy-secret");
    expect(xml).not.toContain("digital-secret");
    expect(xml).not.toContain("restrito.pdf");
    expect(findSlimsP2pBook([book], record["@_ID"])).toEqual(book);
  });

  it("atende a consulta index.php?resultXML e filtra o campo recebido do SLiMS", async () => {
    listPublicLibraryBooksPage.mockResolvedValue({ books: [book], total: 21, page: 2, pageSize: 20, totalPages: 2 });
    const request = new Request("https://geef.example/index.php?resultXML=true&search=Search&page=2&title=A%C3%A7%C3%A3o");
    const response = await GET(request);
    const xml = await response.text();
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/xml");
    expect(listPublicLibraryBooksPage).toHaveBeenCalledWith({ titulo: "Ação" }, 2, 20);
    expect(parse(xml).modsCollection.mods["@_ID"]).toBe(slimsP2pId(book.id));
    expect(parse(xml).modsCollection.resultInfo.modsResultNum).toBe("21");
    expect(parse(xml).modsCollection.resultInfo.modsResultPage).toBe("2");
  });

  it("atende o detalhe inXML pelo ID opaco numérico e recusa IDs inválidos", async () => {
    const id = slimsP2pId(book.id);
    getPublicLibraryBookBySlimsP2pId.mockResolvedValue(book);
    const response = await GET(new Request(`https://geef.example/index.php?p=show_detail&inXML=true&id=${id}`));
    expect(response.status).toBe(200);
    expect(parse(await response.text()).modsCollection.mods["@_ID"]).toBe(id);
    expect(getPublicLibraryBookBySlimsP2pId).toHaveBeenCalledWith(id);
    const invalid = await GET(new Request("https://geef.example/index.php?inXML=true&id=../../etc/passwd"));
    expect(invalid.status).toBe(400);
  });

  it("não revela metadata privada quando o catálogo público está indisponível", async () => {
    listPublicLibraryBooksPage.mockRejectedValue(new Error("private database detail"));
    const response = await GET(new Request("https://geef.example/index.php?resultXML=true&keywords=obra"));
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("private database detail");
  });

  it("não varre catálogo para um ID P2P desconhecido", async () => {
    getPublicLibraryBookBySlimsP2pId.mockResolvedValue(null);
    const response = await GET(new Request("https://geef.example/index.php?inXML=true&id=123456789"));
    expect(response.status).toBe(404);
    expect(getPublicLibraryBookBySlimsP2pId).toHaveBeenCalledWith("123456789");
  });

  it("recusa URL acima de 8 KiB antes de consultar o catálogo", async () => {
    const response = await GET(new Request(`https://geef.example/index.php?resultXML=true&keywords=${"x".repeat(8_192)}`));
    expect(response.status).toBe(414);
    expect(listPublicLibraryBooksPage).not.toHaveBeenCalled();
    expect(getPublicLibraryBookBySlimsP2pId).not.toHaveBeenCalled();
  });

  it("permite serializar o registro de detalhe sem alterar a identificação numérica", () => {
    const parsed = parse(serializeSlimsP2pDetail(book));
    expect(parsed.modsCollection.mods["@_ID"]).toBe(slimsP2pId(book.id));
    expect(parsed.modsCollection.mods.subject.topic).toBe("História");
  });

  it("limita campos e assuntos antes de montar XML público", () => {
    const oversized = {
      ...book,
      titulo: "x".repeat(100_000),
      autor: "y".repeat(100_000),
      assuntos: Array.from({ length: 100 }, (_, index) => ({ id: `subject-${index}`, nome: "z".repeat(100_000), principal: index === 0 })),
    } satisfies PublicLibraryBook;
    const xml = serializeSlimsP2pResults(Array.from({ length: 20 }, (_, index) => ({ ...oversized, id: `${book.id}-${index}` })), 20, 1);
    const parsed = parse(xml).modsCollection;

    expect(parsed.mods).toHaveLength(20);
    expect(parsed.mods[0].titleInfo.title).toHaveLength(500);
    expect(parsed.mods[0].subject).toHaveLength(20);
    expect(new TextEncoder().encode(xml).byteLength).toBeLessThan(2_000_000);
  });
});
