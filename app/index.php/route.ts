import { listPublicLibraryBooks, type PublicLibrarySearch } from "@/lib/biblioteca/public-biblioteca";
import { findSlimsP2pBook, serializeSlimsP2pDetail, serializeSlimsP2pResults } from "@/lib/biblioteca/slims-p2p";

export const dynamic = "force-dynamic";
const XML_HEADERS = {
  "Content-Type": "application/xml; charset=utf-8",
  "Cache-Control": "public, max-age=60, s-maxage=60",
  "X-Content-Type-Options": "nosniff",
};

function xmlResponse(xml: string, status = 200) {
  return new Response(xml, { status, headers: XML_HEADERS });
}

function publicError(status: number, message: string) {
  return new Response(message, {
    status,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  try {
    if (params.get("inXML") === "true") {
      const id = params.get("id") ?? "";
      if (!/^\d{1,16}$/.test(id)) return publicError(400, "Identificador bibliográfico inválido.");
      const books = await listPublicLibraryBooks();
      const book = findSlimsP2pBook(books, id);
      return book ? xmlResponse(serializeSlimsP2pDetail(book)) : publicError(404, "Registro bibliográfico não encontrado.");
    }
    if (params.get("resultXML") !== "true") return publicError(404, "Serviço de cópia de catálogo SLiMS não encontrado.");

    const keyword = (params.get("keywords") ?? "").trim().slice(0, 120);
    const field = params.get("title") !== null ? "title" : params.get("author") !== null ? "author" : params.get("isbn") !== null ? "isbn" : "all";
    const query = (params.get(field === "all" ? "keywords" : field) ?? keyword).trim().slice(0, 120);
    if (query.length < 2) return publicError(400, "Informe ao menos dois caracteres para buscar no catálogo.");

    const search: PublicLibrarySearch = field === "title" ? { titulo: query }
      : field === "author" ? { autor: query }
        : field === "isbn" ? { isbn: query }
          : { busca: query };
    const results = await listPublicLibraryBooks(search);
    const pageValue = Number(params.get("page") ?? "1");
    const page = Number.isInteger(pageValue) && pageValue > 0 ? Math.min(pageValue, 10_000) : 1;
    const start = (page - 1) * 20;
    return xmlResponse(serializeSlimsP2pResults(results.slice(start, start + 20), results.length, page));
  } catch {
    return publicError(503, "O catálogo P2P está temporariamente indisponível.");
  }
}
