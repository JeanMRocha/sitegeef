import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Fatia 2 do corpo: listas sobre foto (Escalas, Avisos, Notícias) na
// mesma base das cenas de Quem Somos — decisão de Jean, 26/12/2026.
// Contratos de fonte, no padrão de tests/corpo-efeitos.test.ts.
const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");
const componente = read("components/lista-sobre-foto.tsx");
const css = read("styles/lista-sobre-foto.css");
const layout = read("app/layout.tsx");
const escalas = read("app/escalas/page.tsx");
const avisos = read("app/reuniao-publica/avisos/page.tsx");
const noticias = read("app/noticias/page.tsx");

describe("corpo fatia 2: lista sobre foto, base única", () => {
  it("foto vem da fonte única, pela chave da tela", () => {
    expect(componente).toContain('from "@/lib/hero-images"');
    expect(componente).toContain("heroImageMedia(image)");
    // Foto decorativa atrás do conteúdo: alt vazio + aria-hidden.
    expect(componente).toContain('alt=""');
    expect(componente).toContain('aria-hidden="true"');
    expect(componente).toContain('loading="lazy"');
  });

  it("as 3 telas montam o mesmo componente com a foto delas", () => {
    expect(escalas).toContain('<ListaSobreFoto\n        image="salao"');
    expect(avisos).toContain('<ListaSobreFoto image="avisos"');
    expect(noticias).toContain('<ListaSobreFoto image="acao"');
    for (const fonte of [escalas, avisos, noticias]) {
      expect(fonte).toContain("lista-cartao");
      expect(fonte).not.toContain("content-card--glass");
    }
  });

  it("Escalas sem estilo inline de layout (só o --i da entrada)", () => {
    const estilos = escalas.match(/style=\{\{/g) ?? [];
    expect(estilos).toHaveLength(2);
    expect(escalas).toContain('style={{ "--i": index } as CSSProperties}');
    expect(escalas).not.toContain("gridTemplateColumns");
    expect(escalas).not.toContain("rgba(247, 239, 252");
    // Linhas empilham no celular; colunas só a partir de 720px.
    expect(css).toContain(".escala-linha--funcoes");
    expect(css).toContain("@media (min-width: 720px)");
  });

  it("Notícias preserva o conteúdo integral e o estado vazio", () => {
    expect(noticias).toContain("{item.conteudo && <p>{item.conteudo}</p>}");
    expect(noticias).toContain("Nenhuma notícia publicada no momento");
    expect(noticias).toContain('.limit(30)');
    // Quebras do texto publicado não somem no cartão.
    expect(css).toContain("white-space: pre-line");
  });

  it("Avisos preserva título, quando, conteúdo e estado vazio", () => {
    expect(avisos).toContain("{aviso.titulo}");
    expect(avisos).toContain("{aviso.quando}");
    expect(avisos).toContain("{aviso.conteudo}");
    expect(avisos).toContain("Nenhum aviso");
  });

  it("uma foto fixa atrás da lista longa, sem esticar nem repetir", () => {
    expect(css).toContain(".lista-cena-bg");
    expect(css).toContain("position: sticky");
    expect(css).toContain("height: 100svh");
    expect(css).toContain("overflow-x: clip");
  });

  it("leitura: vidro opaco, contraste sem depender da foto", () => {
    expect(css).toContain("background: rgba(255, 251, 247, 0.88)");
    expect(css).toContain("backdrop-filter: blur(18px) saturate(145%)");
    expect(css).toContain(":root.dark .lista-cartao");
  });

  it("acessibilidade: alvo 44px, foco visível, movimento reduzido", () => {
    expect(css).toContain("min-height: 44px");
    expect(css).toContain(".lista-cartao a:focus-visible");
    expect(css).toContain("outline: 2px solid var(--uva-700)");
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    expect(css).toContain("animation: none");
    // Conteúdo nasce visível: nada de opacity 0 esperando animação.
    expect(css).not.toContain("opacity: 0;");
  });

  it("CSS da base importado uma vez, no layout", () => {
    expect(layout).toContain('import "@/styles/lista-sobre-foto.css";');
  });
});
