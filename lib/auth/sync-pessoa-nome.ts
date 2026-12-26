import { createServiceRoleClient } from "@/lib/supabase/service-role";
import {
  deveSincronizarNome,
  nomeDoPerfilProvedor,
} from "@/lib/pessoa-nome";

/**
 * Sincroniza `pessoas.nome` com o nome do perfil do provedor (Google).
 *
 * Só grava quando o nome atual é vazio ou derivado do prefixo do e-mail;
 * nome editado manualmente (tela de pessoas ou perfil) nunca é
 * sobrescrito. Falha aqui não pode bloquear o login: quem chama trata.
 */
export async function sincronizarNomePessoaDoPerfil(user: {
  id: string;
  email?: string | null;
  user_metadata?: Record<string, unknown> | null;
}): Promise<void> {
  const nomePerfil = nomeDoPerfilProvedor(user.user_metadata);
  if (!nomePerfil || !user.email) return;

  const supabase = createServiceRoleClient();
  const email = user.email.trim().toLowerCase();

  const { data: usuario } = await supabase
    .from("usuarios_sistema")
    .select("pessoa_id")
    .eq("id", user.id)
    .maybeSingle();

  const pessoaQuery = supabase.from("pessoas").select("id, nome, email");
  const { data: pessoa } = usuario?.pessoa_id
    ? await pessoaQuery.eq("id", usuario.pessoa_id).maybeSingle()
    : await pessoaQuery.eq("email", email).maybeSingle();

  if (!pessoa || !deveSincronizarNome(pessoa, nomePerfil)) return;

  await supabase
    .from("pessoas")
    .update({ nome: nomePerfil, atualizado_em: new Date().toISOString() })
    .eq("id", pessoa.id);
}

/**
 * Nome editado manualmente no perfil vira o nome cadastrado da pessoa
 * vinculada (fonte única). Edição manual sempre vence.
 */
export async function gravarNomeManualPessoa(
  userId: string,
  email: string | null | undefined,
  nome: string,
): Promise<void> {
  const nomeLimpo = nome.trim().slice(0, 120);
  if (!nomeLimpo) return;

  const supabase = createServiceRoleClient();
  const { data: usuario } = await supabase
    .from("usuarios_sistema")
    .select("pessoa_id")
    .eq("id", userId)
    .maybeSingle();

  const query = supabase
    .from("pessoas")
    .update({ nome: nomeLimpo, atualizado_em: new Date().toISOString() });
  if (usuario?.pessoa_id) {
    await query.eq("id", usuario.pessoa_id);
  } else if (email) {
    await query.eq("email", email.trim().toLowerCase());
  }
}
