import { requireModuleAccess } from "@/lib/auth/permissions";
import { parseMarcXmlFile } from "@/lib/biblioteca/sru-catalog";

const MARCXML_FILE_LIMIT = 1_000_000;

export async function POST(request: Request) {
  try {
    await requireModuleAccess("pode_biblioteca", ["bibliotecario"]);
    const form = await request.formData();
    const file = form.get("arquivo");
    if (!(file instanceof File) || file.size === 0 || file.size > MARCXML_FILE_LIMIT) {
      return Response.json({ error: "Selecione um arquivo MARCXML de até 1 MB." }, { status: 400 });
    }
    const result = parseMarcXmlFile(await file.text());
    return Response.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("Access denied")) {
      return Response.json({ error: "Acesso negado ao catálogo da Biblioteca." }, { status: 403 });
    }
    if (error instanceof Error && (error.message.includes("MARCXML") || error.message.includes("XML inválida"))) {
      return Response.json({ error: error.message }, { status: 400 });
    }
    console.error("[biblioteca/marcxml] Falha ao ler arquivo de catalogação:", error);
    return Response.json({ error: "Não foi possível ler o arquivo MARCXML." }, { status: 500 });
  }
}
