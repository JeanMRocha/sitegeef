import { requireModuleAccess } from "@/lib/auth/permissions";
import { parseBibliographicImportFile, type RemoteCatalogRecord } from "@/lib/biblioteca/sru-catalog";
import {
  BIBLIOTECA_MARC_IMPORT_MAX_RECORDS,
  marcCatalogKey,
  toCatalogImportItems,
  validateMarcImportRecords,
} from "@/lib/biblioteca/marc-import";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { revalidatePath } from "next/cache";

const CATALOG_IMPORT_FILE_LIMIT = 1_000_000;
const CATALOG_LOOKUP_BATCH_SIZE = 50;

async function existingCatalogKeys(records: RemoteCatalogRecord[]) {
  const supabase = createServiceRoleClient();
  const keys = records.map(marcCatalogKey);
  const existingWorkKeys = new Set<string>();
  for (let offset = 0; offset < keys.length; offset += CATALOG_LOOKUP_BATCH_SIZE) {
    const batch = keys.slice(offset, offset + CATALOG_LOOKUP_BATCH_SIZE);
    const { data: books, error: bookError } = await supabase
      .from("catalogo_livros")
      .select("id,chave_catalogo")
      .in("chave_catalogo", batch);
    if (bookError) throw new Error(bookError.message);
    const bookIds = (books ?? []).map((book) => book.id);
    if (!bookIds.length) continue;
    const { data: works, error: workError } = await supabase.from("obras").select("livro_id").in("livro_id", bookIds);
    if (workError) throw new Error(workError.message);
    const linkedBookIds = new Set((works ?? []).map((work) => work.livro_id));
    for (const book of books ?? []) {
      if (linkedBookIds.has(book.id)) existingWorkKeys.add(book.chave_catalogo);
    }
  }
  return existingWorkKeys;
}

async function parseRecords(file: File) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const parsed = parseBibliographicImportFile(bytes, BIBLIOTECA_MARC_IMPORT_MAX_RECORDS + 1);
  if (parsed.total > BIBLIOTECA_MARC_IMPORT_MAX_RECORDS) {
    throw new Error(`O arquivo MARC ultrapassa o limite de ${BIBLIOTECA_MARC_IMPORT_MAX_RECORDS} registros.`);
  }
  return { format: parsed.format, records: validateMarcImportRecords(parsed.records) };
}

export async function POST(request: Request) {
  try {
    await requireModuleAccess("pode_biblioteca_consultar", ["bibliotecario"]);
    const form = await request.formData();
    const action = form.get("acao");
    if (action !== "prever" && action !== "importar") return Response.json({ error: "Ação inválida." }, { status: 400 });
    if (action === "importar") await requireModuleAccess("pode_biblioteca_operar", ["bibliotecario"]);
    const file = form.get("arquivo");
    if (!(file instanceof File) || file.size === 0 || file.size > CATALOG_IMPORT_FILE_LIMIT) {
      return Response.json({ error: "Selecione um arquivo MARCXML ou MARC21 ISO 2709 de até 1 MB." }, { status: 400 });
    }
    if (action === "importar" && form.get("confirmacao") !== "sim") {
      return Response.json({ error: "Confirme a importação dos registros revisados." }, { status: 400 });
    }

    let parsed;
    try {
      parsed = await parseRecords(file);
    } catch (error) {
      return Response.json({ error: error instanceof Error ? error.message : "O arquivo bibliográfico é inválido." }, { status: 400 });
    }

    if (action === "importar") {
      const authenticated = await createClient();
      const { data, error } = await authenticated.rpc("library_import_catalog_marc", {
        p_items: toCatalogImportItems(parsed.records),
      });
      if (error) {
        if (["23514", "22023", "22P02"].includes(error.code ?? "")) return Response.json({ error: error.message }, { status: 400 });
        throw new Error(error.message);
      }
      if (data?.created) revalidatePath("/admin/biblioteca");
      return Response.json({ format: parsed.format, result: {
        created: data?.created ?? 0,
        skipped: data?.skipped_existing ?? data?.skipped ?? 0,
        subjectsLinked: data?.subjects_linked ?? 0,
      } }, { headers: { "Cache-Control": "private, no-store" } });
    }

    const existingKeys = await existingCatalogKeys(parsed.records);
    const records = parsed.records.map((record) => ({ ...record, exists: existingKeys.has(marcCatalogKey(record)) }));
    const existentes = records.filter((record) => record.exists).length;
    return Response.json({ format: parsed.format, total: records.length, novos: records.length - existentes, existentes, records }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("Access denied")) {
      return Response.json({ error: "Acesso negado ao catálogo da Biblioteca." }, { status: 403 });
    }
    console.error("[biblioteca/catalogo/importar-marc] Falha ao ler arquivo de catalogação:", error);
    return Response.json({ error: "Não foi possível ler o arquivo bibliográfico." }, { status: 500 });
  }
}
