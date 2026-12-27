import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  LIMIAR_RETORNO_TOPO_PX,
  LIMIAR_ROLAGEM_FUNDO_PX,
  resolverEstadoCabecalho,
  rotaTemCabecalhoSobreFoto,
} from "@/lib/site-header-overlay";

const css = readFileSync(join(process.cwd(), "styles/site-header.css"), "utf8");
const header = readFileSync(
  join(process.cwd(), "components/site-header.tsx"),
  "utf8",
);

describe("cabeçalho sobre a foto: opt-in Home, Quem Somos, fatias 1a e 1b", () => {
  it("aceita as rotas migradas com foto conferida", () => {
    for (const rota of [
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
      // Aliases de tela migrada (print de Jean, 26/12/2026).
      "/reuniao-publica/escalas",
      "/reuniao-publica/programacao",
      // Login compacto (print de Jean, 26/12/2026).
      "/login",
    ]) {
      expect(rotaTemCabecalhoSobreFoto(rota)).toBe(true);
    }
    // Fatia 2 do menu: foto de assunto (decisão de Jean).
    expect(rotaTemCabecalhoSobreFoto("/agenda")).toBe(true);
    expect(rotaTemCabecalhoSobreFoto("/evangelho-no-lar/guia")).toBe(true);
    // Área interna (print de Jean, 27/12/2026): foto discreta da sede.
    expect(rotaTemCabecalhoSobreFoto("/minha-area")).toBe(true);
    expect(rotaTemCabecalhoSobreFoto("/perfil")).toBe(true);
    expect(rotaTemCabecalhoSobreFoto("/leitor")).toBe(false);
    // Detalhe do livro: rota dinâmica por prefixo, sem casar irmãs.
    expect(rotaTemCabecalhoSobreFoto("/biblioteca/livros/abc-123")).toBe(true);
    expect(rotaTemCabecalhoSobreFoto("/biblioteca/leitor")).toBe(false);
    expect(rotaTemCabecalhoSobreFoto("/biblioteca")).toBe(false);
    expect(rotaTemCabecalhoSobreFoto("/admin/painel")).toBe(false);
    expect(rotaTemCabecalhoSobreFoto(null)).toBe(false);
  });

  it("tela sem opt-in nasce sem-foto, mesmo no topo", () => {
    expect(
      resolverEstadoCabecalho({ pathname: "/biblioteca", scrollY: 0, menuAberto: false }),
    ).toBe("sem-foto");
    expect(
      resolverEstadoCabecalho({ pathname: "/admin", scrollY: 0, menuAberto: false }),
    ).toBe("sem-foto");
  });
});

describe("cabeçalho sobre a foto: estados", () => {
  it("fatias 1a/1b nascem sobre-foto no topo, fundo ao rolar", () => {
    for (const rota of ["/noticias", "/contato", "/biblioteca/livros", "/estatuto-e-regras", "/participe/doacoes", "/atividades", "/privacidade", "/agenda", "/evangelho-no-lar/guia", "/biblioteca/livros/abc-123"]) {
      expect(
        resolverEstadoCabecalho({ pathname: rota, scrollY: 0, menuAberto: false }),
      ).toBe("sobre-foto");
      expect(
        resolverEstadoCabecalho({
          pathname: rota,
          scrollY: LIMIAR_ROLAGEM_FUNDO_PX + 1,
          menuAberto: false,
        }),
      ).toBe("rolado");
    }
  });

  it("topo é sobre-foto; passou do limiar, fundo entra", () => {
    expect(
      resolverEstadoCabecalho({ pathname: "/", scrollY: 0, menuAberto: false }),
    ).toBe("sobre-foto");
    expect(
      resolverEstadoCabecalho({
        pathname: "/quem-somos",
        scrollY: LIMIAR_ROLAGEM_FUNDO_PX + 1,
        menuAberto: false,
      }),
    ).toBe("rolado");
  });

  it("voltar ao topo restaura sobre-foto, com histerese sem piscada", () => {
    expect(
      resolverEstadoCabecalho({
        pathname: "/",
        scrollY: LIMIAR_RETORNO_TOPO_PX,
        menuAberto: false,
        estadoAnterior: "rolado",
      }),
    ).toBe("sobre-foto");
    const meio = Math.floor((LIMIAR_RETORNO_TOPO_PX + LIMIAR_ROLAGEM_FUNDO_PX) / 2);
    expect(
      resolverEstadoCabecalho({
        pathname: "/",
        scrollY: meio,
        menuAberto: false,
        estadoAnterior: "rolado",
      }),
    ).toBe("rolado");
    expect(
      resolverEstadoCabecalho({
        pathname: "/",
        scrollY: meio,
        menuAberto: false,
        estadoAnterior: "sobre-foto",
      }),
    ).toBe("sobre-foto");
  });

  it("menu aberto sustenta o fundo mesmo no topo", () => {
    expect(
      resolverEstadoCabecalho({ pathname: "/", scrollY: 0, menuAberto: true }),
    ).toBe("rolado");
  });
});

describe("cabeçalho sobre a foto: contrato visual no CSS", () => {
  it("overlay é fixo, sem margem, com safe-area e foto no topo", () => {
    expect(css).toContain(".site-header--overlay");
    expect(css).toContain("position: fixed");
    expect(css).toContain("env(safe-area-inset-top");
    expect(css).toContain(".site-shell:has(> .site-header--overlay) .story-hero");
    expect(css).toContain("scroll-margin-top");
  });

  it("sobre-foto é transparente com texto claro e véu de topo", () => {
    expect(css).toContain(".site-header--overlay.is-over-photo");
    expect(css).toContain("background: transparent");
    expect(css).toContain("color: #fffaf5");
    expect(css).toContain("rgba(18, 8, 14, 0.55)");
  });

  it("alvos de toque de pelo menos 44px e foco visível sobre a foto", () => {
    expect(css).toContain("min-height: 44px");
    expect(css).toContain("width: 44px");
    expect(css).toContain(".site-header--overlay.is-over-photo :focus-visible");
  });

  it("movimento reduzido troca de estado sem transição", () => {
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    expect(css).toContain(".site-header--overlay");
  });

  it("componente usa a fonte única e não renderiza no admin", () => {
    expect(header).toContain('from "@/lib/site-header-overlay"');
    expect(header).toContain("data-header-state");
    expect(header).toContain('pathname.startsWith("/admin")');
  });
});

describe("ajuste 26/12/2026: mesmo cabeçalho, fundo total, logo legível", () => {
  it("abas de palavras flutuantes saíram: tela migrada usa menu de ícones", () => {
    // Decisão de Jean em 26/12/2026; ver lib/menu-icones.ts e
    // tests/menu-icones.test.ts. A barra flutuante da #42 foi removida.
    expect(css).not.toContain(".site-header--overlay .site-context-tabs");
  });

  it("altura do cabeçalho mobile é de uma fileira nas duas telas", () => {
    expect(css).not.toContain("0.35rem + 44px + env(safe-area-inset-top");
  });

  it("fundo ao rolar e véu ocupam a largura total da tela", () => {
    expect(css).toContain(".site-header--overlay.is-scrolled::after");
    expect(css).toContain("width: 100vw");
    expect(css).toContain(":root.dark .site-header--overlay.is-scrolled::after");
  });

  it("logo tem sombra e vidro semitransparente sobre foto e no escuro", () => {
    expect(css).toContain("drop-shadow(0 1px 6px rgba(0, 0, 0, 0.55))");
    expect(css).toContain(":root.dark .site-header--overlay .site-header-brand");
  });
});
