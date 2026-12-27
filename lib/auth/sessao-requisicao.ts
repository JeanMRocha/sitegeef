import { cache } from "react";
import { cookies } from "next/headers";

import { createClient } from "@/lib/supabase/server";
import { withTimeout } from "@/lib/admin/safe-supabase";
import {
  classificarSessaoAdmin,
  type ResultadoSessaoAdmin,
} from "@/lib/auth/sessao-admin";

/**
 * Sessão única por requisição do admin (print de Jean,
 * 27/12/2026: já logado, o painel pediu login de novo mesmo
 * depois da correção do layout).
 *
 * Causa: cada camada chamava `auth.getUser()` por conta —
 * layout do admin, AdminModuleGate via getUserPermissions,
 * página — e só o layout classificava a falha. No gate,
 * qualquer erro virava `null` e redirect para /login.
 *
 * Fonte única: layout, gate e permissões leem daqui. O
 * `cache()` do React deduplica por requisição no servidor
 * (uma confirmação só, sem corrida de refresh entre camadas);
 * fora de requisição (testes) ele apenas executa a função.
 * Classificação é a da #54: transitório nunca é logout.
 * Nenhuma permissão muda — quem decide acesso continua sendo
 * perfil/flags/RBAC, como antes.
 */

export type UsuarioSessaoAdmin = {
  id: string;
  email: string | null;
  app_metadata?: Record<string, unknown>;
  user_metadata?: {
    full_name?: string;
    name?: string;
    avatar_url?: string;
  } | null;
};

export type SessaoRequisicao = {
  user: UsuarioSessaoAdmin | null;
  sessao: ResultadoSessaoAdmin;
  supabase: Awaited<ReturnType<typeof createClient>>;
};

type ErroAuth = {
  name?: string;
  status?: number;
  code?: string;
  message?: string;
} | null;

const TIMEOUT_SESSAO_MS = 4500;

async function temCookieSessao(): Promise<boolean> {
  try {
    const cookieStore = await cookies();
    return cookieStore
      .getAll()
      .some(
        (cookie) =>
          cookie.name.startsWith("sb-") && cookie.name.includes("auth-token"),
      );
  } catch {
    // Fora de requisição (testes): sem cookie para conferir.
    return false;
  }
}

function registrarFalha(error: ErroAuth, timeout: boolean) {
  // Log de servidor para fechar a causa, sem PII nem mensagem
  // crua do provedor: só nome/status/código do erro.
  console.error(
    JSON.stringify({
      evento: "sessao_admin_nao_confirmada",
      timeout,
      erro_nome: error?.name ?? null,
      erro_status: error?.status ?? null,
      erro_codigo: error?.code ?? null,
    }),
  );
}

export const resolverSessaoAdmin = cache(
  async (): Promise<SessaoRequisicao> => {
    const supabase = await createClient();
    const cookieSessao = await temCookieSessao();
    const TIMEOUT = Symbol("timeout-sessao");

    let user: UsuarioSessaoAdmin | null = null;
    let sessao: ResultadoSessaoAdmin = { tipo: "transitorio" };

    // Transitório tenta de novo uma vez, como na #54.
    for (let tentativa = 0; tentativa < 2 && sessao.tipo === "transitorio"; tentativa += 1) {
      try {
        const resultado = await withTimeout(
          supabase.auth.getUser() as PromiseLike<{
            data: { user: UsuarioSessaoAdmin | null };
            error: ErroAuth;
          }>,
          TIMEOUT_SESSAO_MS,
          TIMEOUT as unknown as {
            data: { user: UsuarioSessaoAdmin | null };
            error: ErroAuth;
          },
        );
        if ((resultado as unknown) === TIMEOUT) {
          sessao = classificarSessaoAdmin({ user: null, timeout: true });
          if (tentativa === 1) registrarFalha(null, true);
        } else {
          user = resultado.data.user;
          sessao = classificarSessaoAdmin({
            user,
            error: resultado.error,
            temCookieSessao: cookieSessao,
          });
          if (sessao.tipo === "transitorio" && tentativa === 1) {
            registrarFalha(resultado.error, false);
          }
        }
      } catch (error) {
        sessao = classificarSessaoAdmin({
          user: null,
          error: error as ErroAuth,
          temCookieSessao: cookieSessao,
        });
        if (sessao.tipo === "transitorio" && tentativa === 1) {
          registrarFalha(error as ErroAuth, false);
        }
      }
    }

    return { user: sessao.tipo === "autenticado" ? user : null, sessao, supabase };
  },
);
