import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Fatia 3 do corpo: telas glass próprio (Reunião, Institucional,
// Estatuto, Identidade Visual, Contato) na base única lista-sobre-foto
// — decisão de Jean, 26/12/2026. Contratos de fonte, no padrão de
// tests/corpo-listas.test.ts.
const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");
const css = read("styles/lista-sobre-foto.css");
const reuniao = read("app/reuniao-publica/page.tsx");
const institucional = read("app/institucional/page.tsx");
const estatuto = read("app/estatuto-e-regras/page.tsx");
const identidade = read("app/identidade-visual/page.tsx");
const contato = read("components/contact-page.tsx");
const telas = [reuniao, institucional, estatuto, identidade, contato];

describe("corpo fatia 3: glass próprio na base única", () => {
  it("as 5 telas montam o mesmo componente com a foto delas", () => {
    expect(reuniao).toContain('<ListaSobreFoto image="reuniao-noite"');
    expect(institucional).toContain('<ListaSobreFoto image="pioneiros"');
    expect(estatuto).toContain('<ListaSobreFoto image="hero-casa"');
    expect(identidade).toContain('image="missao-luz"');
    expect(contato).toContain('image="sede"');
    for (const fonte of telas) {
      expect(fonte).toContain("lista-cartao");
      expect(fonte).not.toContain("content-card--glass");
      expect(fonte).not.toContain("public-glass");
    }
  });

  it("Reunião: áreas são cartão-link inteiro, alvos preservados", () => {
    expect(reuniao).toContain("lista-cartao lista-cartao--link");
    for (const href of [
      "/reuniao-publica/programacao",
      "/reuniao-publica/live",
      "/reuniao-publica/escalas",
      "/reuniao-publica/musicas",
      "/reuniao-publica/avisos",
      "/reuniao-publica/leitura",
    ]) {
      expect(reuniao).toContain(href);
    }
    expect(css).toContain(".lista-cartao--link");
    expect(css).toContain(".lista-cartao--link:focus-visible");
  });

  it("Institucional e Estatuto: nenhum texto/dado some", () => {
    expect(institucional).toContain("https://www.febnet.org.br");
    expect(institucional).toContain("{copy.geefSummary}");
    expect(institucional).toContain("{copy.commitmentText}");
    expect(estatuto).toContain("resumo_estatuto");
    expect(estatuto).toContain("meses_minimos_frequentador");
    expect(estatuto).toContain("{norma.conteudo}");
    expect(estatuto).toContain("lista-grade--leitura");
  });

  it("Identidade: prévia/download da logo intactos, sem grade inline", () => {
    expect(identidade).toContain("BrandLogoDisclosure");
    expect(identidade).toContain("previewBackground");
    expect(identidade).toContain("{brand.descricao}");
    expect(identidade).not.toContain("gridTemplateColumns");
    expect(css).toContain(".lista-cena .brand-disclosure-item");
  });

  it("Contato: formulário, mapa e canais intactos sobre a foto", () => {
    expect(contato).toContain("ContactMessageForm");
    expect(contato).toContain("contactFormId");
    expect(contato).toContain("mapEmbedSrc");
    expect(contato).toContain("contact.phone.href");
    expect(contato).toContain("contact.email.href");
    expect(contato).toContain("lista-cartao contact-message-panel");
    // Canais em cartão opaco; social é alvo de 44px.
    expect(css).toContain(".lista-cena .contact-mini-card");
    expect(css).toContain(".lista-cena .contact-social-rail-link");
  });

  it("leitura e acessibilidade da base valem para as 5", () => {
    expect(css).toContain("background: rgba(255, 251, 247, 0.88)");
    expect(css).toContain(".lista-cartao ul");
    expect(css).toContain("min-height: 44px");
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    expect(css).not.toContain("opacity: 0;");
  });
});
