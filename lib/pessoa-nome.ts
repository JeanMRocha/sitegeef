/**
 * Nome da pessoa como fonte única de exibição (E5).
 *
 * Regra: `pessoas.nome` é o nome cadastrado e é ele que aparece como autor.
 * O nome do perfil Google (`user_metadata.full_name`/`name`) só preenche o
 * cadastro quando ele ainda não tem nome de verdade (vazio ou igual ao
 * prefixo do e-mail, que foi derivado automaticamente). Nome editado
 * manualmente nunca é sobrescrito pela sincronização do login.
 */

export type PessoaNome = {
  nome?: string | null;
  email?: string | null;
};

export function prefixoEmail(email?: string | null): string | null {
  const prefixo = email?.trim().toLowerCase().split("@")[0];
  return prefixo ? prefixo : null;
}

/** Nome vindo do perfil do provedor (Google grava full_name/name). */
export function nomeDoPerfilProvedor(
  metadata?: Record<string, unknown> | null,
): string | null {
  if (!metadata) return null;
  for (const chave of ["full_name", "name", "nome"] as const) {
    const valor = metadata[chave];
    if (typeof valor === "string" && valor.trim()) {
      return valor.trim().slice(0, 120);
    }
  }
  return null;
}

/**
 * True quando o nome gravado não é um nome de verdade: vazio ou derivado
 * automaticamente do prefixo do e-mail. Só nesses casos a sincronização
 * com o perfil pode preencher/corrigir.
 */
export function nomeEhAutomatico(pessoa: PessoaNome): boolean {
  const nome = pessoa.nome?.trim().toLowerCase();
  if (!nome) return true;
  const prefixo = prefixoEmail(pessoa.email);
  return prefixo !== null && nome === prefixo;
}

/**
 * Decide se o login deve gravar o nome do perfil em `pessoas.nome`.
 * Precedência: nome manual > nome do perfil > (nunca) prefixo do e-mail.
 */
export function deveSincronizarNome(
  pessoa: PessoaNome,
  nomePerfil: string | null,
): boolean {
  if (!nomePerfil) return false;
  if (pessoa.nome?.trim() === nomePerfil) return false;
  return nomeEhAutomatico(pessoa);
}

/**
 * Nome para exibir como autor. Sem nome de verdade, sinaliza perfil
 * incompleto em vez de apresentar o prefixo do e-mail como se fosse nome.
 */
export function nomeExibicaoAutor(pessoa?: PessoaNome | null): string {
  if (!pessoa || nomeEhAutomatico(pessoa)) {
    return "Perfil incompleto (sem nome cadastrado)";
  }
  return pessoa.nome!.trim();
}
