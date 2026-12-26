import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Corpo com efeitos sobre foto (cenas de Quem Somos nas demais
// telas — decisão de Jean, 26/12/2026). Contratos de fonte, no
// mesmo padrão de tests/menu-icones.test.ts.
const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");
const contentPage = read("components/content-page.tsx");
const editorialStory = read("components/editorial-story.tsx");
const css = read("styles/story-cenas.css");
const layout = read("app/layout.tsx");

describe("corpo com efeitos sobre foto — fatia 1 (conteúdo de uma seção)", () => {
  it("tela de conteúdo com 1+ seção usa as cenas do EditorialStory", () => {
    expect(contentPage).toContain("page.sections.length >= 1");
    expect(contentPage).toContain("<EditorialStory");
  });

  it("fora documentado: evangelho-no-lar, sequência e agenda não entram", () => {
    expect(contentPage).toContain('slug !== "evangelho-no-lar"');
    expect(contentPage).toContain("!sequenceDiagram");
    expect(contentPage).toContain("!isAgenda");
  });

  it("herói amplo só com 2+ cenas; com uma cena o intro não some", () => {
    expect(contentPage).toContain(
      "const heroAmplo = useEditorialStory && page.sections.length >= 2;",
    );
    expect(contentPage).toContain("compact={!heroAmplo}");
    expect(contentPage).toContain("!compactHero && !heroAmplo");
  });

  it("cena única é compacta e a foto rotaciona pelo slug", () => {
    expect(editorialStory).toContain("story-scene--compacta");
    expect(editorialStory).toContain("sections.length === 1");
    expect(editorialStory).toContain("deslocamento");
    expect(css).toContain(".story-scene--compacta");
  });

  it("reduced-motion desliga animação e não esconde conteúdo", () => {
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    expect(css).toContain("animation: none");
    expect(css).toContain("transition: none");
    // JS do EditorialStory já marca tudo visível sem movimento.
    expect(editorialStory).toContain("prefers-reduced-motion: reduce");
    expect(editorialStory).toContain("is-visible");
  });

  it("CSS da base é importado uma vez, no layout", () => {
    expect(layout).toContain('import "@/styles/story-cenas.css";');
  });
});
