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

// Fatia 1 de fotos por tela (26/12/2026, editoriais aprovadas por Jean):
// 11 telas com foto própria. Diretas passam a chave ao PublicHero;
// de conteúdo resolvem pelo mapa slug→chave.
const diretas: Record<string, HeroImageKey> = {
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
    const chaves = [
      "fachada", // Home mantém
      resolveHeroImage("quem-somos"),
      resolveHeroImage("evangelho-no-lar"),
      ...Object.values(diretas),
    ];
    expect(chaves).toHaveLength(11);
    expect(new Set(chaves).size).toBe(11);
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

  it("demais telas de conteúdo inalteradas (regra anterior preservada)", () => {
    expect(resolveHeroImage("participe")).toBe("acao");
    expect(resolveHeroImage("participe-doacoes")).toBe("acao");
    expect(resolveHeroImage("participe-voluntariado")).toBe("acao");
    for (const slug of ["atividades", "estudos", "agenda", "programacao", "reuniao-publica-leitura"]) {
      expect(resolveHeroImage(slug), slug).toBe("salao");
    }
    for (const slug of ["evangelizacao", "atendimento-fraterno", "doacoes", "ao-vivo", "lgpd", "cookies", "privacidade"]) {
      expect(resolveHeroImage(slug), slug).toBe("fachada");
    }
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
