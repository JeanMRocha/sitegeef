import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { contextMenus } from "@/lib/admin-context-navigation";
import {
  ADMIN_SHELL_AREAS,
  ADMIN_SHELL_LATERAL_AREAS,
  ADMIN_SHELL_ROUTES,
} from "@/lib/admin-shell-navigation";
import { ADMIN_USER_MENU_LINKS } from "@/lib/admin-user-navigation";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");
const lateral = read("components/admin/admin-menu-lateral.tsx");
const header = read("components/admin/admin-header.tsx");
const perfil = read("components/admin/admin-user-menu.tsx");
const submenu = read("components/admin/admin-context-menu.tsx");
const css = read("styles/admin-menu-lateral.css");
const layout = read("app/admin/layout.tsx");
const sessaoRequisicao = read("lib/auth/sessao-requisicao.ts");

// Desenho aprovado por Jean em 27/12/2026: menu principal como
// aba lateral, submenu em ícones no topo, logo e avatar no
// topo, Sistema dentro do perfil para reduzir o menu.
describe("admin: menu lateral (Jean, 27/12/2026)", () => {
  it("lateral tem os grupos de trabalho, sem Sistema nem Perfil", () => {
    expect(ADMIN_SHELL_LATERAL_AREAS.map((item) => item.key)).toEqual([
      "painel",
      "geef",
      "pessoas",
      "reuniao-publica",
      "governanca",
      "documentos",
      "operacao",
    ]);
    // Nenhuma área some do cadastro: Sistema e Perfil seguem
    // existindo, com rota própria.
    expect(ADMIN_SHELL_AREAS.map((item) => item.key)).toContain("sistema");
    expect(ADMIN_SHELL_ROUTES.sistema).toBe("/admin/sistema");
    expect(ADMIN_SHELL_ROUTES.perfil).toBe("/admin/perfil");
  });

  it("Sistema inteiro vai para o perfil, sem perder item", () => {
    expect(contextMenus.sistema?.length).toBeGreaterThan(0);
    expect(perfil).toContain("contextMenus.sistema");
    expect(perfil).toContain("Sistema");
    // Mesma visibilidade de hoje: sem filtro novo por permissão.
    expect(perfil).not.toContain("pode_");
    expect(header).not.toContain("ADMIN_SHELL_TOP_AREAS");
  });

  it("submenu de cada grupo continua completo na fonte única", () => {
    for (const area of ADMIN_SHELL_LATERAL_AREAS) {
      if (area.key === "painel") continue;
      expect(contextMenus[area.key]?.length ?? 0).toBeGreaterThan(0);
    }
    expect(submenu).toContain("admin-context-menu-capsula");
    expect(submenu).toContain("scrollIntoView");
    expect(submenu).toContain('aria-current');
  });

  it("aba recolhida expande com rótulos e fecha ao escolher", () => {
    expect(lateral).toContain("admin-lateral-veu");
    expect(lateral).toContain("aria-expanded");
    expect(lateral).toContain("Escape");
    expect(lateral).toContain("setExpandida(false)");
    expect(lateral).toContain("setSelecionada(item.key)");
    // Sem JS, ícone é link para a home do grupo.
    expect(lateral).toContain("href={routes[item.key]}");
    // Foco devolvido ao fechar com Esc/escolher.
    expect(lateral).toContain("toggleRef.current?.focus()");
  });

  it("logo leva à home administrativa e avatar fica no topo", () => {
    expect(header).toContain('href="/admin/painel"');
    expect(header).toContain("AdminUserMenu");
    expect(header).toContain("admin-header-titulo");
    expect(header).not.toContain("AdminShellTabs");
  });

  it("perfil sem emoji, ícones do registro único", () => {
    for (const item of ADMIN_USER_MENU_LINKS) {
      expect(item.label).not.toMatch(/\p{Extended_Pictographic}/u);
    }
    expect(perfil).not.toContain("🌐");
    expect(perfil).toContain('from "@/components/site-icons"');
    expect(perfil).not.toContain("<svg");
  });

  it("celular aba fina, desktop lateral aberta recolhível", () => {
    expect(css).toContain("width: 3.5rem");
    expect(css).toContain(".admin-lateral.is-expandida");
    expect(css).toContain("@media (min-width: 1024px)");
    expect(css).toContain("width: 13.5rem");
    expect(css).toContain(".admin-lateral.is-recolhida");
    expect(css).toContain("env(safe-area-inset-left");
    expect(css).toContain("min-height: 44px");
    expect(css).toContain(":focus-visible");
    expect(css).toContain("prefers-reduced-motion");
    // Lateral entra depois do mobile: vence as regras do topo.
    expect(layout.indexOf("admin-mobile.css")).toBeLessThan(
      layout.indexOf("admin-menu-lateral.css"),
    );
    // Correção de sessão (#54) não regride: a classificação
    // vive no resolvedor único (fatia 1) e o layout só decide
    // pelo tipo — transitório nunca vai para o login.
    expect(sessaoRequisicao).toContain("classificarSessaoAdmin");
    expect(layout).toContain("resolverSessaoAdmin");
    expect(layout).toContain("sessao.tipo === 'sem-sessao'");
    expect(layout).toContain("sessao.tipo === 'transitorio'");
    expect(layout).toContain("SessaoTransitoria");
  });
});
