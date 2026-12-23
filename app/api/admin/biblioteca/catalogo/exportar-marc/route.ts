import { requireModuleAccess } from "@/lib/auth/permissions";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { serializeBibliotecaMarcBinary, serializeBibliotecaMarcXml, type MarcXmlExportBook } from "@/lib/biblioteca/marcxml-export";

const PAGE_SIZE = 1000;
const MAX_BOOKS = 10_000;
const MAX_OUTPUT_BYTES = 25_000_000;

async function fetchBooks(supabase: ReturnType<typeof createServiceRoleClient>) {
  const books: MarcXmlExportBook[] = [];
  for (let start = 0; start <= MAX_BOOKS; start += PAGE_SIZE) {
    const end = start + PAGE_SIZE - 1;
    const { data, error } = await (supabase as any).from("catalogo_livros")
      .select("id,titulo,autor,editora,isbn,edicao,ano_publicacao,local_publicacao,descricao_fisica,classificacao,numero_chamada,serie")
      .eq("ativo", true)
      .order("id")
      .range(start, end);
    if (error) throw new Error("Falha ao carregar as obras do catálogo.");
    books.push(...(data ?? []));
    if (books.length > MAX_BOOKS) throw new Error("O catálogo ultrapassou o limite de 10.000 registros por exportação.");
    if (!data || data.length < PAGE_SIZE) return books;
  }
  return books;
}

function relationName(value: unknown) {
  if (Array.isArray(value)) value = value[0];
  return value && typeof value === "object" && "nome" in value && typeof value.nome === "string" ? value.nome : "";
}

export async function GET(request: Request) {
  try {
    await requireModuleAccess("pode_biblioteca_consultar", ["bibliotecario"]);
    const format = new URL(request.url).searchParams.get("formato") ?? "marcxml";
    if (format !== "marcxml" && format !== "iso2709") {
      return Response.json({ error: "Formato bibliográfico inválido." }, { status: 400 });
    }
    const supabase = createServiceRoleClient();
    const books = await fetchBooks(supabase);
    const groupedAuthors = new Map<string, Array<{ nome: string; papel: string; ordem: number }>>();
    const groupedSubjects = new Map<string, string[]>();

    for (let start = 0; start < books.length; start += 200) {
      const batch = books.slice(start, start + 200).map((book) => book.id);
      const [authorRows, subjectRows] = await Promise.all([
        (supabase as any).from("catalogo_livro_autores")
          .select("livro_id,ordem,papel,autor:catalogo_autores(nome)").in("livro_id", batch),
        (supabase as any).from("catalogo_livro_assuntos")
          .select("livro_id,assunto:catalogo_assuntos(nome,ativo)").in("livro_id", batch),
      ]);
      if (authorRows.error || subjectRows.error) throw new Error("Falha ao carregar autoridades bibliográficas.");
      for (const row of authorRows.data ?? []) {
        const nome = relationName(row.autor);
        if (!nome) continue;
        const group = groupedAuthors.get(row.livro_id) ?? [];
        group.push({ nome, papel: row.papel, ordem: row.ordem });
        groupedAuthors.set(row.livro_id, group);
      }
      for (const row of subjectRows.data ?? []) {
        const relation = Array.isArray(row.assunto) ? row.assunto[0] : row.assunto;
        if (!relation?.ativo || typeof relation.nome !== "string") continue;
        const group = groupedSubjects.get(row.livro_id) ?? [];
        group.push(relation.nome);
        groupedSubjects.set(row.livro_id, group);
      }
    }

    const records = books.map((book) => ({
      ...book,
      autores: groupedAuthors.get(book.id) ?? [],
      assuntos: groupedSubjects.get(book.id) ?? [],
    }));
    const output = format === "iso2709" ? serializeBibliotecaMarcBinary(records) : serializeBibliotecaMarcXml(records);
    const outputBytes = typeof output === "string" ? Buffer.byteLength(output, "utf8") : output.byteLength;
    if (outputBytes > MAX_OUTPUT_BYTES) {
      return Response.json({ error: "A exportação ultrapassou o limite de 25 MB; divida o catálogo antes de exportar." }, { status: 413 });
    }
    return new Response(output, {
      headers: {
        "Content-Type": format === "iso2709" ? "application/marc; charset=utf-8" : "application/marcxml+xml; charset=utf-8",
        "Content-Disposition": `attachment; filename="biblioteca-geef.${format === "iso2709" ? "mrc" : "marcxml"}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("Access denied")) {
      return Response.json({ error: "Acesso negado ao catálogo da Biblioteca." }, { status: 403 });
    }
    if (error instanceof Error && error.message.includes("ultrapassou o limite")) {
      return Response.json({ error: error.message }, { status: 413 });
    }
    console.error("[biblioteca/catalogo] Falha na exportação MARC:", error);
    return Response.json({ error: "Não foi possível exportar o catálogo MARC." }, { status: 500 });
  }
}
