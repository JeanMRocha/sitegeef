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
  /** Cookie de sessão presente na requisição. */
  temCookieSessao?: boolean;
}): ResultadoSessaoAdmin {
  if (resultado.user) return { tipo: "autenticado" };
  if (resultado.timeout) return { tipo: "transitorio" };
  if (erroTransitorioDeSessao(resultado.error)) return { tipo: "transitorio" };
  // Print de Jean 27/12/2026 (admin pedindo login já logado, sem
  // aviso de sessão expirada): 401/sessão ausente COM cookie de
  // sessão presente é corrida de refresh, não logout — quem não
  // tem sessão de verdade não tem cookie. Transitório: tenta de
  // novo, nunca login direto. Sem cookie, 401 é login.
  if (resultado.temCookieSessao && erroDeSessaoAusente(resultado.error)) {
    return { tipo: "transitorio" };
  }
  // Sem usuário e sem erro transitório (sem cookie, token inválido ou
  // expirado de verdade): aí sim é login.
  return { tipo: "sem-sessao" };
}

function erroDeSessaoAusente(error: ErroAuth): boolean {
  if (!error) return false;
  if (error.status === 401 || error.status === 403) return true;
  if (error.name === "AuthSessionMissingError") return true;
  const codigo = error.code ?? "";
  return /session_not_found|session_expired|refresh_token_not_found|invalid.*token/i.test(
    codigo,
  );
}
