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
// Fatia 1b: telas diretas com PublicHero fora do ContentPage.
const fatia1bDiretas: Record<string, string> = {
  "/estatuto-e-regras": read("app/estatuto-e-regras/page.tsx"),
  "/identidade-visual": read("app/identidade-visual/page.tsx"),
  "/escalas": read("app/escalas/page.tsx"),
  "/reuniao-publica/avisos": read("app/reuniao-publica/avisos/page.tsx"),
};
// Fatia 1b via ContentPage: slug é chave de conteúdo; a rota real vai
// explícita na prop `rota` (decisão de migrar só nas listas-fonte).
const fatia1bContentPage: Record<string, string> = {
  "/reuniao-publica/leitura": read("app/reuniao-publica/leitura/page.tsx"),
  "/participe/doacoes": read("app/participe/doacoes/page.tsx"),
  "/participe/voluntariado": read("app/participe/voluntariado/page.tsx"),
  "/programacao": read("app/programacao/page.tsx"),
};
// Fatia 1b slugs de conteúdo ([slug]): rota = /<slug>, sem lista na tela.
const fatia1bSlugs = [
  "/atividades",
  "/evangelizacao",
  "/atendimento-fraterno",
  "/estudos",
  "/evangelho-no-lar",
  "/participe",
  "/doacoes",
  "/ao-vivo",
  "/lgpd",
  "/cookies",
  "/privacidade",
];
const fatia1a: Record<string, string> = {
  "/noticias": read("app/noticias/page.tsx"),
  "/reuniao-publica": read("app/reuniao-publica/page.tsx"),
  "/contato": read("components/contact-page.tsx"),
  "/institucional": read("app/institucional/page.tsx"),
  "/biblioteca/livros": read("app/biblioteca/livros/page.tsx"),
};

describe("menu de ícones: base única para todas as telas", () => {
  it("fatias migradas: Home, Quem Somos, 1a e 1b com foto", () => {
    expect([...ROTAS_MENU_ICONES]).toEqual([
      "/",
      "/quem-somos",
      "/noticias",
      "/reuniao-publica",
      "/contato",
      "/institucional",
      "/biblioteca/livros",
      "/estatuto-e-regras",
      "/identidade-visual",
      "/escalas",
      "/reuniao-publica/avisos",
      "/reuniao-publica/leitura",
      "/participe/doacoes",
      "/participe/voluntariado",
      "/programacao",
      "/atividades",
      "/evangelizacao",
      "/atendimento-fraterno",
      "/estudos",
      "/evangelho-no-lar",
      "/participe",
      "/doacoes",
      "/ao-vivo",
      "/lgpd",
      "/cookies",
      "/privacidade",
      // Aliases que reexportam tela migrada (print de Jean,
      // 26/12/2026: menu duplicado em /reuniao-publica/escalas).
      "/reuniao-publica/escalas",
      "/reuniao-publica/programacao",
      // Login compacto (print de Jean, 26/12/2026).
      "/login",
      // Fatia 2 (26/12/2026): foto de assunto por tela (decisão de Jean).
      "/agenda",
      "/evangelho-no-lar/guia",
      // Área interna (print de Jean, 27/12/2026).
      "/minha-area",
      "/perfil",
      "/leitor",
      "/leitor/historico",
      "/leitor/associacao",
      "/biblioteca/leitor",
    ]);
    for (const rota of ROTAS_MENU_ICONES) {
      expect(rotaUsaMenuIcones(rota)).toBe(true);
    }
    // Próximas fatias entram aqui, uma a uma, sem variante por tela.
    expect(rotaUsaMenuIcones("/agenda")).toBe(true);
    expect(rotaUsaMenuIcones("/biblioteca")).toBe(false);
    expect(rotaUsaMenuIcones("/minha-area")).toBe(true);
    expect(rotaUsaMenuIcones("/perfil")).toBe(true);
    expect(rotaUsaMenuIcones("/leitor")).toBe(true);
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
    for (const rota of [
      ...Object.keys(fatia1bDiretas),
      ...Object.keys(fatia1bContentPage),
      ...fatia1bSlugs,
    ]) {
      expect(rotaExibeBreadcrumb(rota)).toBe(false);
    }
    expect(rotaExibeBreadcrumb("/agenda")).toBe(false);
    expect(rotaExibeBreadcrumb("/minha-area")).toBe(false);
    expect(rotaExibeBreadcrumb("/perfil")).toBe(false);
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

  it("fatia 1b monta o menu pela fonte única, sem lista própria", () => {
    for (const [rota, fonte] of Object.entries(fatia1bDiretas)) {
      expect(fonte).toContain("@/lib/menu-icones");
      // Aspas simples ou duplas conforme o estilo do arquivo da tela.
      expect(fonte).toMatch(new RegExp(`menuIcones=\\{rotaUsaMenuIcones\\(["']${rota}["']\\)\\}`));
      expect(fonte).toMatch(new RegExp(`rotaExibeBreadcrumb\\(["']${rota}["']\\)`));
    }
    // Via ContentPage: rota real explícita; menu/breadcrumb derivados
    // das listas dentro do ContentPageView, sem regra na tela.
    for (const [rota, fonte] of Object.entries(fatia1bContentPage)) {
      expect(fonte).toMatch(new RegExp(`rota=["']${rota}["']`));
    }
    expect(contentPage).toContain("rotaProp ?? `/${slug}`");
    expect(contentPage).toContain("menuIcones={migrada}");
  });

  it("grupo ativo da fatia 1b (sem grupo: escalas, programação, legais)", () => {
    expect(findActiveNavGroup("/estatuto-e-regras")?.key).toBe("quem-somos");
    expect(findActiveNavGroup("/identidade-visual")?.key).toBe("quem-somos");
    expect(findActiveNavGroup("/reuniao-publica/avisos")?.key).toBe("reuniao-publica");
    expect(findActiveNavGroup("/reuniao-publica/leitura")?.key).toBe("reuniao-publica");
    expect(findActiveNavGroup("/participe/doacoes")?.key).toBe("participe");
    expect(findActiveNavGroup("/participe/voluntariado")?.key).toBe("participe");
    expect(findActiveNavGroup("/participe")?.key).toBe("participe");
    for (const rota of ["/atividades", "/evangelizacao", "/atendimento-fraterno", "/estudos", "/evangelho-no-lar"]) {
      expect(findActiveNavGroup(rota)?.key).toBe("oferecemos");
    }
    // Fora de PUBLIC_NAV_GROUPS: nenhum ícone aceso, sem erro (como /contato).
    for (const rota of ["/escalas", "/programacao", "/doacoes", "/ao-vivo", "/lgpd", "/cookies", "/privacidade"]) {
      expect(findActiveNavGroup(rota)).toBeUndefined();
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

describe("menu de ícones: aliases sem menu duplicado (print de Jean)", () => {
  it("alias de tela migrada usa ícones, sem abas nem breadcrumb", () => {
    // /reuniao-publica/escalas reexporta /escalas e
    // /reuniao-publica/programacao reexporta /programacao: a tela
    // monta os ícones, então a rota precisa estar nas listas-fonte,
    // senão o cabeçalho mantém as abas de palavras por cima.
    for (const rota of ["/reuniao-publica/escalas", "/reuniao-publica/programacao"]) {
      expect(rotaUsaMenuIcones(rota)).toBe(true);
      expect(rotaExibeBreadcrumb(rota)).toBe(false);
      expect(findActiveNavGroup(rota)?.key).toBe("reuniao-publica");
    }
    expect(read("app/reuniao-publica/escalas/page.tsx")).toContain(
      'from "@/app/escalas/page"',
    );
    expect(read("app/reuniao-publica/programacao/page.tsx")).toContain(
      'from "@/app/programacao/page"',
    );
  });

  it("abas de contexto não repetem rótulo (Início duplicado)", () => {
    // O cabeçalho prefixa "Início" (/) às abas do grupo; nenhum link
    // do grupo pode usar o mesmo rótulo curto.
    for (const group of PUBLIC_NAV_GROUPS) {
      const rotulos = ["Início", ...group.links.map((l) => l.shortLabel ?? l.label)];
      expect(new Set(rotulos).size).toBe(rotulos.length);
    }
    const reuniao = PUBLIC_NAV_GROUPS.find((g) => g.key === "reuniao-publica");
    expect(reuniao?.links[0].shortLabel).toBe("Visão geral");
  });
});

describe("menu de ícones: fatia 2 — foto de assunto (decisão de Jean)", () => {
  const fatia2: Record<string, string> = {
    "/agenda": read("components/agenda/agenda-view.tsx"),
    "/evangelho-no-lar/guia": read("components/evangelho-lar-guide.tsx"),
    "/biblioteca/livros/[id]": read("app/biblioteca/livros/[id]/page.tsx"),
  };
  const chaves: Record<string, string> = {
    "/agenda": "agenda",
    "/evangelho-no-lar/guia": "guia-evangelho",
    "/biblioteca/livros/[id]": "livro-detalhe",
  };

  it("rotas exatas e prefixo dinâmico do detalhe do livro", () => {
    expect(rotaUsaMenuIcones("/agenda")).toBe(true);
    expect(rotaUsaMenuIcones("/evangelho-no-lar/guia")).toBe(true);
    // Rota dinâmica: qualquer id casa pelo prefixo, sem casar irmãs.
    expect(rotaUsaMenuIcones("/biblioteca/livros/abc-123")).toBe(true);
    expect(rotaUsaMenuIcones("/biblioteca/livros")).toBe(true);
    expect(rotaUsaMenuIcones("/biblioteca")).toBe(false);
    expect(rotaUsaMenuIcones("/biblioteca/leitor")).toBe(true);
    expect(rotaExibeBreadcrumb("/biblioteca/livros/abc-123")).toBe(false);
    expect(rotaExibeBreadcrumb("/evangelho-no-lar/guia")).toBe(false);
    expect(rotaExibeBreadcrumb("/agenda")).toBe(false);
  });

  it("as três telas entram na base completa: herói compacto com foto", () => {
    for (const [rota, fonte] of Object.entries(fatia2)) {
      expect(fonte, rota).toContain("@/components/public-hero");
      expect(fonte, rota).toContain("@/lib/menu-icones");
      expect(fonte, rota).toMatch(new RegExp(`image=["']${chaves[rota]}["']`));
      expect(fonte, rota).toContain("compact");
      // Sem variante de menu com fundo: decisão foi foto de assunto.
      expect(fonte, rota).not.toContain('posicao="fundo"');
    }
    expect(fatia2["/agenda"]).toContain("menuIcones={rotaUsaMenuIcones('/agenda')}");
    expect(fatia2["/evangelho-no-lar/guia"]).toContain(
      'menuIcones={rotaUsaMenuIcones("/evangelho-no-lar/guia")}',
    );
    expect(fatia2["/biblioteca/livros/[id]"]).toContain(
      "menuIcones={rotaUsaMenuIcones(`/biblioteca/livros/${book.id}`)}",
    );
    expect(css).not.toContain(".menu-icones--fundo");
    // Cabeçalho transparente sobre a foto nas três (overlay).
    const overlay = read("lib/site-header-overlay.ts");
    expect(overlay).toContain('"/agenda"');
    expect(overlay).toContain('"/evangelho-no-lar/guia"');
    expect(overlay).toContain('"/biblioteca/livros/"');
  });

  it("grupo aceso pela rota (agenda sem grupo, como contato)", () => {
    expect(findActiveNavGroup("/evangelho-no-lar/guia")?.key).toBe("oferecemos");
    expect(findActiveNavGroup("/biblioteca/livros/abc-123")?.key).toBe("biblioteca");
    expect(findActiveNavGroup("/agenda")).toBeUndefined();
  });

  it("nenhuma função some (busca da agenda, reserva, contador do guia)", () => {
    expect(fatia2["/agenda"]).toContain("Buscar atividade");
    expect(fatia2["/agenda"]).toContain("agenda-toolbar");
    expect(fatia2["/biblioteca/livros/[id]"]).toContain("Reservar");
    expect(fatia2["/biblioteca/livros/[id]"]).toContain("Voltar ao catálogo");
    expect(fatia2["/biblioteca/livros/[id]"]).toContain("Ficha MODS XML");
    expect(fatia2["/evangelho-no-lar/guia"]).toContain("evangelho-session-timer");
    expect(fatia2["/evangelho-no-lar/guia"]).toContain("Voltar para a visão geral");
  });
});
