import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { selecionarIndicadores } from "@/lib/carrossel-indicadores";
import { createAdminDashboardViewModel } from "@/lib/admin/dashboard-view-model";
import type { AdminDashboardSummary } from "@/lib/admin/dashboard";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");
const workspace = read("components/admin/admin-dashboard-workspace.tsx");
const shellTabs = read("components/admin/admin-shell-tabs.tsx");
const contextMenu = read("components/admin/admin-context-menu.tsx");
const menuIcones = read("components/admin/admin-menu-icones.tsx");
const header = read("components/admin/admin-header.tsx");
const registroIcones = read("components/site-icons.tsx");
const menuPublico = read("components/menu-icones.tsx");
const css = read("styles/admin-mobile.css");
const adminLayout = read("app/admin/layout.tsx");

// Print de Jean (27/12/2026): 0 tarefeiros, 30 funções, 6 temas,
// 0 escalas publicadas.
const summary = (over: Partial<AdminDashboardSummary> = {}): AdminDashboardSummary => ({
  totalPessoas: 0,
  totalFuncoes: 30,
  totalTemas: 6,
  totalEscalasPublicadas: 0,
  escalaMesAtual: null,
  mesAtual: 12,
  anoAtual: 2026,
  ...over,
});

describe("dashboard admin mobile: estatísticas em carrossel (Jean, 27/12/2026)", () => {
  it("print do Jean: número em destaque, zero recolhido, escala sem publicar é pendência primeiro", () => {
    const { summaryCards } = createAdminDashboardViewModel(summary());
    const { destaques, recolhidos } = selecionarIndicadores(summaryCards);
    expect(destaques.map((i) => i.label)).toEqual([
      "Escalas publicadas",
      "Funções",
      "Temas doutrinários",
    ]);
    expect(recolhidos.map((i) => i.label)).toEqual(["Tarefeiros ativos"]);
    expect(destaques.length + recolhidos.length).toBe(summaryCards.length);
  });

  it("escala publicada deixa de ser pendência; zerada recolhe", () => {
    const { summaryCards } = createAdminDashboardViewModel(
      summary({ escalaMesAtual: { id: "1", status: "publicada" } }),
    );
    const escalas = summaryCards.find((c) => c.label === "Escalas publicadas");
    expect(escalas?.pendencia).toBe(false);
    const { recolhidos } = selecionarIndicadores(summaryCards);
    expect(recolhidos.map((i) => i.label)).toContain("Escalas publicadas");
  });

  it("cada indicador leva à sua área; nenhum dado some", () => {
    const { summaryCards, monthLabel, nextMeetingLabel, scale } =
      createAdminDashboardViewModel(summary());
    for (const card of summaryCards) expect(card.href).toMatch(/^\/admin\//);
    expect(monthLabel).toContain("2026");
    expect(nextMeetingLabel.length).toBeGreaterThan(0);
    expect(scale.title).toBe("Sem escala");
  });

  it("painel usa o carrossel compartilhado, sem cartões enormes nem texto longo", () => {
    expect(workspace).toContain("CarrosselIndicadores");
    expect(workspace).not.toContain("admin-dashboard-compact-grid");
    expect(workspace).not.toContain("admin-dashboard-mini-card");
    expect(workspace).not.toContain("Leitura rápida da operação sem atalhos");
    expect(workspace).toContain("admin-dashboard-info");
    expect(workspace).toContain("Escala do mês");
  });
});

describe("admin mobile: menu superior sem corte escondido", () => {
  it("aba ativa e item de contexto entram na tela sozinhos", () => {
    for (const fonte of [shellTabs, contextMenu]) {
      expect(fonte).toContain('"use client"');
      expect(fonte).toContain("scrollIntoView");
      expect(fonte).toContain('aria-current');
    }
  });

  it("cápsulas de vidro 44px, ativo uva, sem verde chapado", () => {
    expect(adminLayout).toContain("admin-mobile.css");
    expect(css).toContain("min-height: 44px");
    expect(css).toContain("border-radius: 999px");
    expect(css).toContain("var(--nav-tab-active-bg)");
    expect(css).not.toContain("#63d521");
    expect(css).toContain(":focus-visible");
    expect(css).toContain("prefers-reduced-motion");
  });

  it("menu em ícones como os públicos, submenu de ícones ao tocar (Jean, 27/12/2026)", () => {
    expect(header).toContain("AdminMenuIcones");
    expect(menuIcones).toContain("admin-menu-icones-capsula");
    expect(menuIcones).toContain("admin-menu-icones-popover");
    expect(menuIcones).toContain("aria-expanded");
    expect(menuIcones).toContain('aria-haspopup="menu"');
    expect(menuIcones).toContain("Escape");
    expect(menuIcones).toContain("scrollIntoView");
    // Ícones só do registro único, sem emoji nem conjunto paralelo.
    expect(menuIcones).toContain('from "@/components/site-icons"');
    expect(menuIcones).not.toContain("<svg");
    expect(menuPublico).toContain('from "@/components/site-icons"');
    expect(menuPublico).not.toContain("<svg");
    expect(registroIcones).toContain("IconeGrupoPublico");
    expect(registroIcones).toContain("DashboardIcon");
    // Celular esconde palavras; desktop mantém o menu atual.
    expect(css).toContain(".admin-header-middle .admin-shell-tabs");
    expect(css).toContain(".admin-menu-icones-popover");
  });

  it("celular: menu em faixa rolável indicada, logo e avatar acessíveis", () => {
    expect(css).toContain("grid-template-areas");
    expect(css).toContain("mask-image: linear-gradient");
    expect(css).toContain("scroll-snap-type: x proximity");
    expect(css).toContain(".admin-user-menu-trigger");
    expect(css).toContain("width: 2.75rem");
    expect(css).toContain("100vw - 1.5rem - env(safe-area-inset-left");
  });

  it("popover do perfil não vaza à direita (print de Jean, 27/12/2026)", () => {
    // Causa: admin.css ancora em left: 0 até 1023px; a correção
    // precisa cobrir a mesma faixa inteira, não só até 767px.
    const bloco1023 = css.slice(css.indexOf("@media (max-width: 1023px)"));
    expect(bloco1023).toContain(".admin-user-menu-popover");
    expect(bloco1023).toContain("left: auto");
    expect(bloco1023).toContain("right: 0");
    // Largura limitada à tela com safe-area e caixa fechada.
    expect(css).toContain("env(safe-area-inset-left");
    expect(css).toContain("env(safe-area-inset-right");
    expect(css).toContain("box-sizing: border-box");
    // Nome/e-mail longos e itens quebram dentro do cartão.
    expect(css).toContain(".admin-user-menu-info strong");
    expect(css).toContain("overflow-wrap: anywhere");
    // Paisagem baixa: popover rola em vez de sair da tela.
    expect(bloco1023).toContain("max-height: calc(100dvh - 6rem)");
    expect(bloco1023).toContain("overflow-y: auto");
    // admin-mobile.css entra depois de admin.css: a correção vence.
    expect(adminLayout.indexOf("admin.css")).toBeLessThan(
      adminLayout.indexOf("admin-mobile.css"),
    );
  });
});
