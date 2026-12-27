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

  it("AdminLayout não usa mais fallback de usuário nulo no timeout", () => {
    const layout = read("app/admin/layout.tsx");
    expect(layout).toContain("classificarSessaoAdmin");
    expect(layout).not.toContain(
      "supabase.auth.getUser() as PromiseLike<AdminAuthResult>,\n      4500,\n      { data: { user: null }, error: null }",
    );
    expect(layout).toContain("Não foi possível confirmar sua sessão");
    expect(layout).toContain("redirect('/login?next=/admin')");
  });

  it("login explica sessão expirada em vez de pedir login sem motivo", () => {
    const pagina = read("app/login/page.tsx");
    expect(pagina).toContain("session_expired");
    expect(pagina).toContain("Sua sessão expirou. Entre de novo para continuar.");
  });
});
