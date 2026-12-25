"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { invalidateMusicasCache } from "@/lib/admin/cache";
import { requireModuleAccess } from "@/lib/auth/permissions";
import { deleteMusicaVersao, saveMusicaVersao } from "@/lib/musicas";

const ALLOWED_PROFILES = ["diretoria", "secretaria", "comunicacao"];

export async function saveMusicaVersaoAction(formData: FormData) {
  await requireModuleAccess("pode_publicar", ALLOWED_PROFILES);

  const nome = formData.get("nome");
  const id = formData.get("id");
  if (typeof nome !== "string" || !nome.trim()) {
    redirect("/admin/reuniao-publica/musica/versoes/novo?erro=nome-obrigatorio");
  }

  await saveMusicaVersao({
    id: typeof id === "string" && id ? id : undefined,
    nome: nome.trim(),
  });
  invalidateMusicasCache();
  revalidatePath("/admin/reuniao-publica/musica/versoes");
  redirect("/admin/reuniao-publica/musica/versoes");
}

export async function deleteMusicaVersaoAction(id: string) {
  await requireModuleAccess("pode_publicar", ALLOWED_PROFILES);
  if (!id || typeof id !== "string") throw new Error("Versão inválida");

  await deleteMusicaVersao(id);
  invalidateMusicasCache();
  revalidatePath("/admin/reuniao-publica/musica/versoes");
}
