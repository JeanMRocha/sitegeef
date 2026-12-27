import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { contextMenus } from "@/lib/admin-context-navigation";
import {
  ADMIN_SHELL_AREAS,
  ADMIN_SHELL_LATERAL_AREAS,
  ADMIN_SHELL_ROUTES,
  getAdminShellAreaFromPath,
} from "@/lib/admin-shell-navigation";
import { itensDoTopo } from "@/lib/admin-context-navigation";
import { ADMIN_USER_MENU_LINKS } from "@/lib/admin-user-navigation";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");
const lateral = read("components/admin/admin-menu-lateral.tsx");
const header = read("components/admin/admin-header.tsx");
const perfil = read("components/admin/admin-user-menu.tsx");
const submenu = read("components/admin/admin-context-menu.tsx");
const css = read("styles/admin-menu-lateral.css");
const layout = read("app/admin/layout.tsx");
const sessaoRequisicao = read("lib/auth/sessao-requisicao.ts");

// Redistribuição aprovada por Jean em 27/12/2026: lateral é o
// menu principal com mais grupos (Biblioteca, Financeiro e
// Sistema próprios), gaveta escondida no celular, topo só com
// o contexto que cabe, perfil só conta.
describe("admin: menu lateral (Jean, 27/12/2026)", () => {
  it("lateral tem todos os grupos de trabalho, sem Perfil", () => {
    expect(ADMIN_SHELL_LATERAL_AREAS.map((item) => item.key)).toEqual([
      "painel",
      "geef",
      "pessoas",
      "reuniao-publica",
      "biblioteca",
      "financeiro",
      "governanca",
      "documentos",
      "operacao",
      "sistema",
    ]);
    expect(ADMIN_SHELL_AREAS.map((item) => item.key)).toContain("perfil");
    expect(ADMIN_SHELL_ROUTES.sistema).toBe("/admin/sistema");
    expect(ADMIN_SHELL_ROUTES.perfil).toBe("/admin/perfil");
    // Área detectada pela rota, inclusive as que saíram de Operação.
    expect(getAdminShellAreaFromPath("/admin/biblioteca/emprestimos")).toBe("biblioteca");
    expect(getAdminShellAreaFromPath("/admin/financeiro/dre")).toBe("financeiro");
    expect(getAdminShellAreaFromPath("/admin/patrimonio")).toBe("financeiro");
    expect(getAdminShellAreaFromPath("/admin/operacao/escalas")).toBe("operacao");
    expect(getAdminShellAreaFromPath("/admin/sistema/migrations")).toBe("sistema");
    expect(getAdminShellAreaFromPath("/admin/painel")).toBe("painel");
  });

  it("perfil só conta; Sistema é grupo da lateral, sem perder item", () => {
    expect(contextMenus.sistema?.length).toBe(9);
    expect(perfil).not.toContain("contextMenus.sistema");
    expect(ADMIN_USER_MENU_LINKS.map((item) => item.label)).toEqual([
      "Perfil",
      "Minha área",
      "Ver site",
    ]);
    expect(perfil).not.toContain("pode_");
    expect(header).not.toContain("ADMIN_SHELL_TOP_AREAS");
  });

  it("nenhuma rota some na redistribuição", () => {
    const hrefs = Object.values(contextMenus).flatMap((itens) =>
      (itens ?? []).map((item) => item.href),
    );
    // Itens que migraram de Operação seguem alcançáveis.
    for (const href of [
      "/admin/operacao/biblioteca",
      "/admin/biblioteca/emprestimos",
      "/admin/operacao/financeiro",
      "/admin/financeiro/plano-contas",
      "/admin/financeiro/lancamentos",
      "/admin/financeiro/dre",
      "/admin/operacao/patrimonio",
      "/admin/sistema/observabilidade",
    ]) {
      expect(hrefs).toContain(href);
    }
    expect(contextMenus.biblioteca?.length).toBe(2);
    expect(contextMenus.financeiro?.length).toBe(5);
    // Operação enxuta: de 32 para 25 itens.
    expect(contextMenus.operacao?.length).toBe(25);
  });

  it("topo só com o contexto que cabe: no máximo 5, ativo sempre dentro", () => {
    const itens = contextMenus.operacao ?? [];
    expect(itensDoTopo(itens, -1).length).toBe(5);
    const comAtivo = itensDoTopo(itens, 20);
    expect(comAtivo.length).toBe(5);
    expect(comAtivo).toContain(itens[20]);
    expect(comAtivo[0]).toBe(itens[0]);
    expect(itensDoTopo(contextMenus.financeiro ?? [], 3).length).toBe(5);
    expect(itensDoTopo(contextMenus.biblioteca ?? [], -1).length).toBe(2);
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

  it("gaveta escondida abre pelo botão Menu e fecha ao escolher/fora/Esc", () => {
    expect(lateral).toContain("admin-lateral-veu");
    expect(lateral).toContain("aria-expanded");
    expect(lateral).toContain("Escape");
    expect(lateral).toContain("onGavetaChange(false)");
    expect(lateral).toContain("AdminBotaoMenu");
    expect(header).toContain("AdminBotaoMenu");
    // Grupo abre seus itens dentro da gaveta.
    expect(lateral).toContain("admin-lateral-itens");
    expect(lateral).toContain("setGrupoAberto");
    // Painel sem submenu no topo.
    expect(lateral).toContain('area === "painel"');
    expect(lateral).toContain("itensDoTopo");
    // Sem JS, lateral visível e grupos alcançáveis.
    expect(lateral).toContain("<noscript>");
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

  it("celular gaveta escondida, desktop lateral aberta recolhível", () => {
    expect(css).toContain("transform: translateX(-105%)");
    expect(css).toContain("visibility: hidden");
    expect(css).toContain(".admin-botao-menu");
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
