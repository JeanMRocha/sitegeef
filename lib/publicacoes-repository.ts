import type { SupabaseClient } from "@supabase/supabase-js";

type PublicacaoInput = { titulo: string; tipo?: string; conteudo?: string; autor_id: string };
type PublicacaoUpdate = { titulo?: string; tipo?: string; conteudo?: string; status?: string };

export function listPublicacoes(supabase: SupabaseClient, status?: string) {
  let query = supabase.from("publicacoes").select("*, autor:pessoas (nome, email)").order("criado_em", { ascending: false });
  if (status) query = query.eq("status", status);
  return query;
}

export function getPublicacao(supabase: SupabaseClient, id: string) {
  return supabase.from("publicacoes").select("*, autor:pessoas (id, nome, email)").eq("id", id).single();
}

export function insertPublicacao(supabase: SupabaseClient, input: PublicacaoInput) {
  return supabase.from("publicacoes").insert([{ ...input, status: "rascunho" }]).select().single();
}

export function updatePublicacaoRecord(supabase: SupabaseClient, id: string, input: PublicacaoUpdate) {
  const payload = { ...input, ...(input.status === "publicado" ? { publicado_em: new Date().toISOString() } : {}) };
  // .select("id") para o chamador distinguir "salvou" de "0 linhas afetadas"
  // (id inexistente ou RLS filtrando a linha), que sem isso volta sem erro.
  return supabase.from("publicacoes").update(payload).eq("id", id).select("id");
}

export function deletePublicacaoRecord(supabase: SupabaseClient, id: string) {
  // Idem: excluir id inexistente/sem permissão não gera erro sem o retorno.
  return supabase.from("publicacoes").delete().eq("id", id).select("id");
}

export function listPessoasDisponiveis(supabase: SupabaseClient) {
  return supabase.from("pessoas").select("id, nome, email").eq("status", "ativo").order("nome");
}
