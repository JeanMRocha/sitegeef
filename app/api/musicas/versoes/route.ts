import { saveMusicaVersao } from "@/lib/musicas";
import { requireModuleAccess } from "@/lib/auth/permissions";
import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  try {
    await requireModuleAccess("pode_publicar", ["diretoria", "secretaria", "comunicacao"]);
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("Access denied:")) {
      return NextResponse.json({ error: "Acesso negado" }, { status: 403 });
    }
    console.error("Error authorizing version creation:", error);
    return NextResponse.json({ error: "Erro ao autorizar operação" }, { status: 500 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Corpo JSON inválido" }, { status: 400 });
  }

  const nome = (body as { nome?: unknown } | null)?.nome;

  if (typeof nome !== "string" || !nome.trim()) {
    return NextResponse.json({ error: "Nome é obrigatório" }, { status: 400 });
  }

  try {
    const data = await saveMusicaVersao({ nome: nome.trim() });
    return NextResponse.json(data);
  } catch (error) {
    console.error("Error creating version:", error);
    return NextResponse.json(
      { error: "Erro ao criar versão" },
      { status: 500 }
    );
  }
}
