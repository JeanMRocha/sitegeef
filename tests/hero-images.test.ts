import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  HERO_IMAGE_MAP,
  HERO_IMAGE_POR_SLUG,
  heroImageMedia,
  resolveHeroImage,
  type HeroImageKey,
} from "@/lib/hero-images";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

// Fotos por tela: fatia 1 (26/12/2026, editoriais aprovadas por Jean,
// 11 telas) + fatia fotos geradas (26/12/2026, imagens geradas
// provisórias por assunto nas 15 telas restantes; legais dividem uma).
// Diretas passam a chave ao PublicHero; de conteúdo resolvem pelo
// mapa slug→chave.
const diretas: Record<string, HeroImageKey> = {
  "app/reuniao-publica/avisos/page.tsx": "avisos",
  "app/reuniao-publica/page.tsx": "reuniao-noite",
  "app/biblioteca/livros/page.tsx": "historia-estudo",
  "app/identidade-visual/page.tsx": "missao-luz",
  "app/estatuto-e-regras/page.tsx": "hero-casa",
  // Mantêm a foto e viram donas dela:
  "app/escalas/page.tsx": "salao",
  "app/noticias/page.tsx": "acao",
  "components/contact-page.tsx": "sede",
  "app/institucional/page.tsx": "pioneiros",
};

describe("fotos por tela: fonte única em lib/hero-images", () => {
  it("cada chave aponta para arquivo existente, sem chave órfã de arquivo", () => {
    for (const [chave, media] of Object.entries(HERO_IMAGE_MAP)) {
      expect(media.src, chave).toMatch(/^\/images\/(geef|editorial)\//);
      expect(existsSync(join(process.cwd(), "public", media.src)), chave).toBe(true);
      expect(media.position, chave).toMatch(/^center \d+%$/);
    }
  });

  it("as 11 telas da fatia 1 têm foto própria (sem repetição entre elas)", () => {
    const { "app/reuniao-publica/avisos/page.tsx": _avisos, ...diretasFatia1 } = diretas;
    const chaves = [
      "fachada", // Home mantém
      resolveHeroImage("quem-somos"),
      resolveHeroImage("evangelho-no-lar"),
      ...Object.values(diretasFatia1),
    ];
    expect(chaves).toHaveLength(11);
    expect(new Set(chaves).size).toBe(11);
  });

  it("fatia fotos geradas: 15 telas com foto por assunto (legais dividem uma)", () => {
    const porSlug: Record<string, HeroImageKey> = {
      "reuniao-publica-leitura": "leitura",
      programacao: "programacao",
      atividades: "atividades",
      estudos: "estudos",
      evangelizacao: "evangelizacao",
      "atendimento-fraterno": "atendimento-fraterno",
      participe: "participe",
      "participe-doacoes": "participe-doacoes",
      "participe-voluntariado": "voluntariado",
      doacoes: "doacoes",
      "ao-vivo": "ao-vivo",
      lgpd: "legais",
      cookies: "legais",
      privacidade: "legais",
    };
    for (const [slug, chave] of Object.entries(porSlug)) {
      expect(HERO_IMAGE_POR_SLUG[slug], slug).toBe(chave);
      expect(resolveHeroImage(slug), slug).toBe(chave);
    }
    // 14 de conteúdo + avisos (direta) = 15 telas, 13 imagens.
    const chaves = [...Object.values(porSlug), diretas["app/reuniao-publica/avisos/page.tsx"]];
    expect(chaves).toHaveLength(15);
    expect(new Set(chaves).size).toBe(13);
    // Provisórias: arquivo gerada-*.jpg até a foto real substituir.
    for (const chave of new Set(chaves)) {
      expect(HERO_IMAGE_MAP[chave].src, chave).toMatch(
        /^\/images\/geef\/gerada-[a-z-]+\.jpg$/,
      );
    }
  });

  it("telas diretas passam a chave da fonte única (aspas simples ou duplas)", () => {
    for (const [arquivo, chave] of Object.entries(diretas)) {
      expect(read(arquivo), arquivo).toMatch(
        new RegExp(`image=["']${chave}["']`),
      );
    }
  });

  it("slug com foto própria resolve pelo mapa", () => {
    expect(HERO_IMAGE_POR_SLUG["quem-somos"]).toBe("reuniao-luz");
    expect(HERO_IMAGE_POR_SLUG["evangelho-no-lar"]).toBe("valores-fraternidade");
    expect(resolveHeroImage("quem-somos")).toBe("reuniao-luz");
    expect(resolveHeroImage("evangelho-no-lar")).toBe("valores-fraternidade");
  });

  it("fatia 2 do menu: foto de assunto nas três telas que faltavam", () => {
    const fatia2: Record<string, HeroImageKey> = {
      "components/agenda/agenda-view.tsx": "agenda",
      "app/biblioteca/livros/[id]/page.tsx": "livro-detalhe",
      "components/evangelho-lar-guide.tsx": "guia-evangelho",
    };
    for (const [arquivo, chave] of Object.entries(fatia2)) {
      expect(read(arquivo), arquivo).toMatch(new RegExp(`image=["']${chave}["']`));
      // Provisórias geradas, mesmo padrão da fatia fotos geradas.
      expect(HERO_IMAGE_MAP[chave].src, chave).toMatch(
        /^\/images\/geef\/gerada-[a-z-]+\.jpg$/,
      );
    }
    expect(new Set(Object.values(fatia2)).size).toBe(3);
    expect(HERO_IMAGE_POR_SLUG["agenda"]).toBe("agenda");
  });

  it("telas sem foto própria mantêm a regra anterior", () => {
    expect(resolveHeroImage("agenda")).toBe("agenda");
    expect(resolveHeroImage("participe-qualquer-outro")).toBe("acao");
  });

  it("slug/chave desconhecidos não quebram: fallback fachada", () => {
    expect(resolveHeroImage("slug-que-nao-existe")).toBe("fachada");
    expect(resolveHeroImage("")).toBe("fachada");
    expect(heroImageMedia("chave-inexistente" as HeroImageKey)).toEqual(
      HERO_IMAGE_MAP.fachada,
    );
  });

  it("PublicHero e ContentPage leem da fonte única, sem mapa local", () => {
    const hero = read("components/public-hero.tsx");
    expect(hero).toContain('from "@/lib/hero-images"');
    expect(hero).not.toContain("HERO_IMAGE_MAP");
    const content = read("components/content-page.tsx");
    expect(content).toContain('import { resolveHeroImage } from "@/lib/hero-images"');
    expect(content).not.toContain("function resolveHeroImage");
  });
});
