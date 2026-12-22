import { unstable_cache } from "next/cache";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

export type PublicLibraryBook = {
  id: string;
  titulo: string;
  autor: string | null;
  editora: string | null;
  categoria: string | null;
  sinopse: string | null;
  capa_url: string | null;
  publico: string | null;
  livro: Array<{ isbn: string | null; idioma: string | null; serie: string | null; identificadores?: Array<{ tipo: string; valor: string }> }>;
  exemplares: Array<{ id: string; situacao: string | null }>;
  documentos_digitais: Array<{ id: string; titulo: string }>;
};

async function loadPublicLibraryBooks(search?: string) {
  const supabase = createServiceRoleClient();
  let bookIds: string[] | null = null;
  if (search?.trim()) {
    const { data: matches, error: searchError } = await (supabase as any)
      .rpc("biblioteca_buscar_catalogo_publico", { p_busca: search.trim().slice(0, 120) });
    if (searchError) return [];
    bookIds = (matches ?? []) as string[];
    if (!bookIds.length) return [];
  }

  let query = supabase
    .from("obras")
    .select("id, livro_id, titulo, autor, editora, categoria, sinopse, capa_url, publico, livro:catalogo_livros(isbn,idioma,serie), exemplares(id, situacao), documentos_digitais:biblioteca_acervo_digital(id,titulo,visibilidade,publicado,ativo)")
    .eq("ativo", true);
  if (bookIds) query = query.in("livro_id", bookIds);
  const { data, error } = await query.order("titulo");

  if (error) return [];
  const books = (data ?? []) as unknown as Array<Omit<PublicLibraryBook, 'livro' | 'documentos_digitais'> & {
    livro_id: string;
    livro: PublicLibraryBook['livro'] | { isbn: string | null; idioma: string | null; serie: string | null } | null;
    documentos_digitais?: Array<{ id: string; titulo: string; visibilidade: string; publicado: boolean; ativo: boolean }> | null;
  }>;
  const catalogIds = [...new Set(books.map((book) => book.livro_id).filter(Boolean))];
  const { data: identifierRows, error: identifierError } = catalogIds.length
    ? await (supabase as any).from('catalogo_identificadores').select('livro_id,tipo,valor').in('livro_id', catalogIds)
    : { data: [], error: null };
  const identifiersByBook = new Map<string, Array<{ tipo: string; valor: string }>>();
  if (!identifierError) {
    for (const row of (identifierRows ?? []) as Array<{ livro_id: string; tipo: string; valor: string }>) {
      identifiersByBook.set(row.livro_id, [...(identifiersByBook.get(row.livro_id) ?? []), { tipo: row.tipo, valor: row.valor }]);
    }
  }
  return books.map((book) => {
    const catalog = Array.isArray(book.livro) ? book.livro[0] : book.livro;
    return {
      ...book,
      livro: [{ isbn: catalog?.isbn ?? null, idioma: catalog?.idioma ?? null, serie: catalog?.serie ?? null, identificadores: identifiersByBook.get(book.livro_id) ?? [] }],
      documentos_digitais: (book.documentos_digitais ?? []).filter((document) => document.ativo && document.publicado && document.visibilidade === 'publico').map(({ id, titulo }) => ({ id, titulo })),
    };
  });
}

const getCachedPublicLibraryBooks = unstable_cache(() => loadPublicLibraryBooks(), ["public-library-books"], {
  revalidate: 60,
  tags: ["public-library-books"],
});

export async function listPublicLibraryBooks(search?: string) {
  if (!search?.trim()) return getCachedPublicLibraryBooks();
  return loadPublicLibraryBooks(search.trim());
}

export function countAvailableLibraryCopies(book: PublicLibraryBook) {
  return book.exemplares.filter((exemplar) => exemplar.situacao === "disponivel").length;
}
