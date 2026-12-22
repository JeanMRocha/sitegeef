"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireModuleAccess } from "@/lib/auth/permissions";
import { validateSlimsP2pDestination } from "@/lib/biblioteca/slims-p2p-client";

const PATH = "/admin/biblioteca/catalogo-remoto";

export async function createSlimsP2pSource(formData: FormData) {
  await requireModuleAccess('pode_biblioteca_operar', ["bibliotecario"]);
  const name = String(formData.get("nome") ?? "").trim();
  const baseUrlInput = String(formData.get("url_base") ?? "").trim();
  if (name.length < 2 || name.length > 80) throw new Error("O nome da fonte deve ter entre 2 e 80 caracteres.");
  const baseUrl = await validateSlimsP2pDestination(baseUrlInput);
  const supabase = await createClient();
  const { data: userResult } = await supabase.auth.getUser();
  const { error } = await supabase.from("biblioteca_servidores_p2p").insert({
    nome: name,
    url_base: baseUrl,
    criado_por: userResult.user?.id ?? null,
  });
  if (error) throw new Error("Não foi possível cadastrar a fonte P2P. Confira se o endereço já foi adicionado.");
  revalidatePath(PATH);
}

export async function toggleSlimsP2pSource(formData: FormData) {
  await requireModuleAccess('pode_biblioteca_operar', ["bibliotecario"]);
  const id = String(formData.get("id") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error("Fonte P2P inválida.");
  const supabase = await createClient();
  const { data: source, error: selectError } = await supabase.from("biblioteca_servidores_p2p").select("ativo").eq("id", id).single();
  if (selectError || !source) throw new Error("Não foi possível carregar a fonte P2P.");
  const { error } = await supabase.from("biblioteca_servidores_p2p").update({ ativo: !source.ativo, atualizado_em: new Date().toISOString() }).eq("id", id);
  if (error) throw new Error("Não foi possível atualizar a fonte P2P.");
  revalidatePath(PATH);
}
