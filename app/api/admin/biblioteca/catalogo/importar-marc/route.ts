import { requireModuleAccess } from "@/lib/auth/permissions";
import { parseBibliographicImportFile } from "@/lib/biblioteca/sru-catalog";

const CATALOG_IMPORT_FILE_LIMIT = 1_000_000;

export async function POST(request: Request) {
  try {
    await requireModuleAccess("pode_biblioteca_consultar", ["bibliotecario"]);
    const form = await request.formData();
    const file = form.get("arquivo");
    if (!(file instanceof File) || file.size === 0 || file.size > CATALOG_IMPORT_FILE_LIMIT) {
      return Response.json({ error: "Selecione um arquivo MARCXML ou MARC21 ISO 2709 de até 1 MB." }, { status: 400 });
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    let result;
    try {
      result = parseBibliographicImportFile(bytes);
    } catch (error) {
      return Response.json({ error: error instanceof Error ? error.message : "O arquivo bibliográfico é inválido." }, { status: 400 });
    }
    return Response.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("Access denied")) {
      return Response.json({ error: "Acesso negado ao catálogo da Biblioteca." }, { status: 403 });
    }
    console.error("[biblioteca/catalogo/importar-marc] Falha ao ler arquivo de catalogação:", error);
    return Response.json({ error: "Não foi possível ler o arquivo bibliográfico." }, { status: 500 });
  }
}
