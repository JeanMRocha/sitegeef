import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { classificarSessaoAdmin } from "@/lib/auth/sessao-admin";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

// Erro relatado por Jean em 27/12/2026: já logado na Minha Área, ao
// entrar no painel admin foi solicitado login novamente. O timeout de
// 4,5s do getUser() tinha fallback { user: null }, então demora/falha
// de rede virava "não logado".
describe("sessão do admin: falha transitória não é logout", () => {
  it("usuário presente é autenticado", () => {
    expect(classificarSessaoAdmin({ user: { id: "1" } }).tipo).toBe("autenticado");
  });

  it("timeout não manda para o login", () => {
    expect(classificarSessaoAdmin({ user: null, timeout: true }).tipo).toBe("transitorio");
  });

  it("erro de rede/5xx não manda para o login", () => {
    expect(
      classificarSessaoAdmin({ user: null, error: { name: "AuthRetryableFetchError" } }).tipo,
    ).toBe("transitorio");
    expect(classificarSessaoAdmin({ user: null, error: { status: 503 } }).tipo).toBe(
      "transitorio",
    );
    expect(
      classificarSessaoAdmin({ user: null, error: { message: "fetch failed" } }).tipo,
    ).toBe("transitorio");
  });

  it("sem sessão de verdade vai para o login", () => {
    expect(classificarSessaoAdmin({ user: null }).tipo).toBe("sem-sessao");
    expect(classificarSessaoAdmin({ user: null, error: { status: 401 } }).tipo).toBe(
      "sem-sessao",
    );
  });

  it("401 com cookie de sessão é corrida de refresh, não logout", () => {
    // Print de Jean 27/12/2026: logado, admin pediu login sem
    // aviso de sessão expirada.
    expect(
      classificarSessaoAdmin({
        user: null,
        error: { status: 401 },
        temCookieSessao: true,
      }).tipo,
    ).toBe("transitorio");
    expect(
      classificarSessaoAdmin({
        user: null,
        error: { name: "AuthSessionMissingError" },
        temCookieSessao: true,
      }).tipo,
    ).toBe("transitorio");
    // Sem cookie, continua sendo login.
    expect(
      classificarSessaoAdmin({
        user: null,
        error: { name: "AuthSessionMissingError" },
        temCookieSessao: false,
      }).tipo,
    ).toBe("sem-sessao");
  });

  it("AdminLayout usa a sessão única, sem fallback de usuário nulo", () => {
    const layout = read("app/admin/layout.tsx");
    expect(layout).toContain("resolverSessaoAdmin");
    expect(layout).not.toContain("supabase.auth.getUser()");
    expect(layout).toContain("SessaoTransitoria");
    expect(layout).toContain("redirect('/login?next=/admin')");
    const tela = read("components/admin/sessao-transitoria.tsx");
    expect(tela).toContain("Não foi possível confirmar sua sessão");
    expect(tela).toContain("Você continua logado");
    expect(tela).toContain("Tentar de novo");
  });

  it("gate e permissões leem a mesma sessão, sem segundo getUser", () => {
    const gate = read("components/admin/admin-module-gate.tsx");
    expect(gate).toContain("getUserPermissionsComSessao");
    expect(gate).toContain("sessao.tipo === 'transitorio'");
    expect(gate).toContain("SessaoTransitoria");
    const permissoes = read("lib/auth/permissions.ts");
    expect(permissoes).toContain("resolverSessaoAdmin");
    expect(permissoes).not.toContain("auth.getUser()");
    const resolvedor = read("lib/auth/sessao-requisicao.ts");
    expect(resolvedor).toContain("cache(");
    expect(resolvedor).toContain("classificarSessaoAdmin");
    // Log sem PII: nome/status/código, nunca e-mail ou mensagem crua.
    expect(resolvedor).toContain("sessao_admin_nao_confirmada");
    expect(resolvedor).not.toContain("user.email");
  });

  it("login explica sessão expirada em vez de pedir login sem motivo", () => {
    const pagina = read("app/login/page.tsx");
    expect(pagina).toContain("session_expired");
    expect(pagina).toContain("Sua sessão expirou. Entre de novo para continuar.");
  });
});
