// Decisão de sessão do painel admin (regra pura, testável).
//
// Erro relatado por Jean em 27/12/2026: já logado na Minha Área, ao
// entrar no admin foi pedido login de novo. Causa no código: o
// AdminLayout envolvia `auth.getUser()` num timeout de 4,5s cujo
// fallback era `{ user: null }` — ou seja, demora ou falha de rede ao
// confirmar a sessão virava "não logado" e redirect para /login, mesmo
// com a sessão válida (a Minha Área lê a sessão sem timeout).
//
// Regra: só vai para /login quem comprovadamente não tem sessão.
// Timeout e erro transitório (rede/5xx) não são logout: tenta de novo
// uma vez e, persistindo, mostra tela de tentar novamente — nunca
// pede login para quem já está logado.

export type ResultadoSessaoAdmin =
  | { tipo: "autenticado" }
  | { tipo: "sem-sessao" }
  | { tipo: "transitorio" };

type ErroAuth = {
  name?: string;
  status?: number;
  code?: string;
  message?: string;
} | null | undefined;

const STATUS_TRANSITORIOS = new Set([0, 408, 425, 429, 500, 502, 503, 504]);

export function erroTransitorioDeSessao(error: ErroAuth): boolean {
  if (!error) return false;
  if (error.name === "AuthRetryableFetchError") return true;
  if (typeof error.status === "number" && STATUS_TRANSITORIOS.has(error.status)) {
    return true;
  }
  const mensagem = error.message ?? "";
  return /fetch failed|network|timeout|timed out|econnreset|socket/i.test(mensagem);
}

export function classificarSessaoAdmin(resultado: {
  user: unknown | null;
  error?: ErroAuth;
  timeout?: boolean;
}): ResultadoSessaoAdmin {
  if (resultado.user) return { tipo: "autenticado" };
  if (resultado.timeout) return { tipo: "transitorio" };
  if (erroTransitorioDeSessao(resultado.error)) return { tipo: "transitorio" };
  // Sem usuário e sem erro transitório (sem cookie, token inválido ou
  // expirado de verdade): aí sim é login.
  return { tipo: "sem-sessao" };
}
