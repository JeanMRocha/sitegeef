import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  ROTAS_MENU_ICONES,
  rotaExibeBreadcrumb,
  rotaUsaMenuIcones,
} from "@/lib/menu-icones";
import { PUBLIC_NAV_GROUPS, findActiveNavGroup } from "@/lib/public-nav";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");
const componente = read("components/menu-icones.tsx");
const css = read("styles/menu-icones.css");
const header = read("components/site-header.tsx");
const home = read("app/page.tsx");
const contentPage = read("components/content-page.tsx");
const publicHero = read("components/public-hero.tsx");
// Fatia 1a: telas diretas que montam o PublicHero fora do ContentPage.
const fatia1a: Record<string, string> = {
  "/noticias": read("app/noticias/page.tsx"),
  "/reuniao-publica": read("app/reuniao-publica/page.tsx"),
  "/contato": read("components/contact-page.tsx"),
  "/institucional": read("app/institucional/page.tsx"),
  "/biblioteca/livros": read("app/biblioteca/livros/page.tsx"),
};

describe("menu de ícones: base única para todas as telas", () => {
  it("fatias migradas: Home, Quem Somos e a 1a com foto", () => {
    expect([...ROTAS_MENU_ICONES]).toEqual([
      "/",
      "/quem-somos",
      "/noticias",
      "/reuniao-publica",
      "/contato",
      "/institucional",
      "/biblioteca/livros",
    ]);
    for (const rota of ROTAS_MENU_ICONES) {
      expect(rotaUsaMenuIcones(rota)).toBe(true);
    }
    // Próximas fatias entram aqui, uma a uma, sem variante por tela.
    expect(rotaUsaMenuIcones("/estatuto-e-regras")).toBe(false);
    expect(rotaUsaMenuIcones("/minha-area")).toBe(false);
    expect(rotaUsaMenuIcones("/admin/painel")).toBe(false);
    expect(rotaUsaMenuIcones(null)).toBe(false);
  });

  it("itens vêm da fonte única (5 grupos, rótulos curtos da Home)", () => {
    expect(PUBLIC_NAV_GROUPS.map((group) => group.shortLabel)).toEqual([
      "A Casa",
      "Atividades",
      "Reunião",
      "Biblioteca",
      "Participe",
    ]);
    expect(componente).toContain("PUBLIC_NAV_GROUPS");
    expect(componente).toContain('from "@/lib/public-nav"');
  });

  it("subpáginas de A Casa seguem alcançáveis pelo popover do grupo", () => {
    const casa = PUBLIC_NAV_GROUPS.find((group) => group.key === "quem-somos");
    expect(casa?.links.map((link) => link.href)).toEqual([
      "/quem-somos",
      "/institucional",
      "/estatuto-e-regras",
      "/identidade-visual",
    ]);
    expect(componente).toContain("activeGroup.links.map");
    expect(componente).toContain('aria-haspopup="menu"');
    expect(componente).toContain("aria-expanded");
  });

  it("grupo ativo é o da rota (Quem Somos acende A Casa; Home, nenhum)", () => {
    expect(findActiveNavGroup("/quem-somos")?.key).toBe("quem-somos");
    expect(findActiveNavGroup("/institucional")?.key).toBe("quem-somos");
    expect(findActiveNavGroup("/")).toBeUndefined();
    expect(componente).toContain("findActiveNavGroup(pathname)");
    expect(componente).toContain("is-route-active");
    expect(componente).toContain("aria-current");
  });
});

describe("menu de ícones: sem abas de palavras nas telas migradas", () => {
  it("cabeçalho não renderiza abas de contexto na rota migrada", () => {
    expect(header).toContain('from "@/lib/menu-icones"');
    expect(header).toContain("rotaUsaMenuIcones(pathname)");
    // Músicas (superfície especial) mantêm as abas próprias por enquanto.
    expect(header).toContain("musicLinks");
  });

  it("Home e Quem Somos montam o mesmo componente", () => {
    expect(home).toContain('import { MenuIcones } from "@/components/menu-icones"');
    expect(home).toContain("<MenuIcones />");
    expect(contentPage).toContain("menuIcones={migrada}");
    expect(publicHero).toContain('<MenuIcones posicao="topo" />');
  });

  it("tela migrada não tem breadcrumb; não migrada mantém", () => {
    // Decisão de Jean (26/12/2026): o menu de ícones é a navegação e o
    // título identifica a página — "Início / Quem somos" sai.
    expect(rotaExibeBreadcrumb("/")).toBe(false);
    expect(rotaExibeBreadcrumb("/quem-somos")).toBe(false);
    for (const rota of Object.keys(fatia1a)) {
      expect(rotaExibeBreadcrumb(rota)).toBe(false);
    }
    expect(rotaExibeBreadcrumb("/estatuto-e-regras")).toBe(true);
    expect(rotaExibeBreadcrumb("/minha-area")).toBe(true);
    expect(rotaExibeBreadcrumb(null)).toBe(true);
    // Ligação pela fonte única, sem lista própria na tela.
    expect(contentPage).toContain("rotaExibeBreadcrumb(rota)");
    // Trava no contrato do herói: com menu de ícones, sem breadcrumb.
    expect(publicHero).toContain("{breadcrumb && !menuIcones && (");
  });

  it("fatia 1a monta o menu pela fonte única, sem lista própria", () => {
    for (const [rota, fonte] of Object.entries(fatia1a)) {
      expect(fonte).toContain("@/lib/menu-icones");
      // Aspas simples ou duplas conforme o estilo do arquivo da tela.
      expect(fonte).toMatch(new RegExp(`menuIcones=\\{rotaUsaMenuIcones\\(["']${rota}["']\\)\\}`));
      expect(fonte).toMatch(new RegExp(`rotaExibeBreadcrumb\\(["']${rota}["']\\)`));
    }
  });

  it("grupo ativo da fatia 1a (contato não pertence a grupo)", () => {
    expect(findActiveNavGroup("/noticias")?.key).toBe("participe");
    expect(findActiveNavGroup("/reuniao-publica")?.key).toBe("reuniao-publica");
    expect(findActiveNavGroup("/institucional")?.key).toBe("quem-somos");
    expect(findActiveNavGroup("/biblioteca/livros")?.key).toBe("biblioteca");
    // /contato não está em PUBLIC_NAV_GROUPS: nenhum ícone aceso, sem erro.
    expect(findActiveNavGroup("/contato")).toBeUndefined();
  });

  it("componente antigo não existe mais (sem cópia/variante)", () => {
    expect(existsSync(join(process.cwd(), "components/hero-icon-nav.tsx"))).toBe(false);
    expect(componente).not.toContain("hero-icon");
    expect(home).not.toContain("HeroIconNav");
  });
});

describe("menu de ícones: contrato visual e acessibilidade", () => {
  it("duas linhas: cápsula de vidro 44px + rótulo embaixo", () => {
    expect(css).toContain(".menu-icones-btn");
    expect(css).toContain("flex-direction: column");
    expect(css).toContain("width: 44px");
    expect(css).toContain("height: 44px");
    expect(css).toContain("backdrop-filter: blur(14px) saturate(140%)");
    expect(css).toContain(".menu-icones-label");
  });

  it("posicao topo sobe o menu para abaixo do cabeçalho, mesmo desenho", () => {
    expect(css).toContain(".menu-icones--topo");
    expect(css).toContain("var(--site-header-overlay-height");
  });

  it("foco visível, alvo do popover ≥44px e movimento reduzido", () => {
    expect(css).toContain(".menu-icones-btn:focus-visible");
    expect(css).toContain("outline: 2px solid #fffaf5");
    expect(css).toContain("min-height: 44px");
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
  });

  it("desktop: menu de ícones some e o cabeçalho de palavras assume", () => {
    expect(css).toContain("@media (min-width: 720px)");
  });
});
