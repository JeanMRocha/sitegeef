import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { rotaUsaMenuIcones } from "@/lib/menu-icones";
import { rotaTemCabecalhoSobreFoto } from "@/lib/site-header-overlay";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");
const pagina = read("app/login/page.tsx");
const formulario = read("components/auth/login-form.tsx");
const css = read("styles/login.css");
const layout = read("app/layout.tsx");

// Print de Jean no celular (26/12/2026): "a tela de login está enorme.
// Remover e esconder os textos para não ter Scroll".
describe("login compacto: primeira tela sem rolagem no celular", () => {
  it("login está na base (ícones no topo, cabeçalho sobre a foto)", () => {
    expect(rotaUsaMenuIcones("/login")).toBe(true);
    expect(rotaTemCabecalhoSobreFoto("/login")).toBe(true);
    expect(pagina).toContain('<MenuIcones posicao="topo" />');
    expect(pagina).toContain("login-page--compacta");
    expect(layout).toContain('import "@/styles/login.css"');
  });

  it("textos longos saíram da primeira tela", () => {
    // Lead do ecossistema e rodapé longo não renderizam mais no cartão
    // (o lead segue só na descrição de metadata).
    expect(pagina).not.toContain("login-modal-lead");
    expect(pagina).not.toContain("copy.login.footer");
    // Caixa "Privacidade no formulário" virou linha com detalhe expansível.
    expect(formulario).not.toContain("LgpdFormNotice");
    expect(formulario).toContain("<details>");
    expect(formulario).toContain("login-privacidade");
  });

  it("nenhuma função some: abas, Google, cadastro, links e erros", () => {
    expect(formulario).toContain("signInWithEmail");
    expect(formulario).toContain("signUpWithEmail");
    expect(formulario).toContain("signInWithGoogle");
    expect(formulario).toContain('href="/privacidade"');
    expect(formulario).toContain('href="/lgpd"');
    expect(formulario).toContain("Ler política");
    expect(formulario).toContain("Canal LGPD");
    expect(formulario).toContain('role="alert"');
    expect(pagina).toContain('href="/estatuto-e-regras"');
    // Consentimentos do cadastro preservados.
    expect(formulario).toContain("termosUso");
    expect(formulario).toContain("politicaPrivacidade");
    expect(formulario).toContain("marketingEmail");
    expect(formulario).toContain("marketingWhatsApp");
  });

  it("alvos de toque e campo sem zoom no celular", () => {
    expect(css).toContain(".login-page--compacta .login-tab");
    expect(css).toMatch(/\.login-tab \{[^}]*min-height: 44px/);
    expect(css).toMatch(/\.form-group input \{[^}]*min-height: 48px/);
    expect(css).toMatch(/\.form-group input \{[^}]*font-size: 1rem/);
    expect(css).toContain("prefers-reduced-motion");
    expect(formulario).toContain('autoComplete="email"');
    expect(formulario).toContain('"current-password"');
    expect(formulario).toContain('"new-password"');
  });
});
