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
  livro: Array<{ isbn: string | null }>;
  exemplares: Array<{ id: string; situacao: string | null }>;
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
    .select("id, titulo, autor, editora, categoria, sinopse, capa_url, publico, livro:catalogo_livros(isbn), exemplares(id, situacao)")
    .eq("ativo", true);
  if (bookIds) query = query.in("livro_id", bookIds);
  const { data, error } = await query.order("titulo");

  if (error) return [];
  return (data ?? []) as PublicLibraryBook[];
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
