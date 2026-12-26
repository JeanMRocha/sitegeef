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

describe("cabeçalho sobre a foto: opt-in só Home e Quem Somos", () => {
  it("aceita apenas as duas rotas do protótipo", () => {
    expect(rotaTemCabecalhoSobreFoto("/")).toBe(true);
    expect(rotaTemCabecalhoSobreFoto("/quem-somos")).toBe(true);
    expect(rotaTemCabecalhoSobreFoto("/noticias")).toBe(false);
    expect(rotaTemCabecalhoSobreFoto("/institucional")).toBe(false);
    expect(rotaTemCabecalhoSobreFoto("/admin/painel")).toBe(false);
    expect(rotaTemCabecalhoSobreFoto(null)).toBe(false);
  });

  it("tela sem opt-in nasce sem-foto, mesmo no topo", () => {
    expect(
      resolverEstadoCabecalho({ pathname: "/noticias", scrollY: 0, menuAberto: false }),
    ).toBe("sem-foto");
    expect(
      resolverEstadoCabecalho({ pathname: "/admin", scrollY: 0, menuAberto: false }),
    ).toBe("sem-foto");
  });
});

describe("cabeçalho sobre a foto: estados", () => {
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
