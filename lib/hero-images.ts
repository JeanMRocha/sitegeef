/**
 * Fonte única das fotos de herói das telas públicas.
 *
 * Foto é dado por tela, não variante: cada chave aponta para um
 * arquivo em public/images/ (reais da casa em geef/, editoriais
 * aprovadas por Jean em 26/12/2026 em editorial/) e seu ponto focal.
 * Nenhuma tela guarda caminho de foto próprio — tela direta passa a
 * chave ao PublicHero; tela de conteúdo resolve pelo mapa slug→chave.
 * Foto nova entra aqui (chave + arquivo) e a tela só aponta a chave.
 * Levantamento: docs/QA_FOTOS_POR_TELA_FATIA1_2026-12-26.md.
 */
export type HeroImageKey =
  | "fachada"
  | "salao"
  | "pioneiros"
  | "acao"
  | "sede"
  | "reuniao-noite"
  | "reuniao-luz"
  | "historia-estudo"
  | "missao-luz"
  | "valores-fraternidade"
  | "hero-casa";

export const HERO_IMAGE_MAP: Record<HeroImageKey, { src: string; position: string }> = {
  fachada: { src: "/images/geef/geef-fachada-2026.jpg", position: "center 30%" },
  salao: { src: "/images/geef/geef-salao-2026.jpg", position: "center 52%" },
  pioneiros: { src: "/images/geef/pioneiros-geef.jpg", position: "center 24%" },
  acao: { src: "/images/geef/acao-fraterna.jpg", position: "center 28%" },
  sede: { src: "/images/geef/sede-geef.jpg", position: "center 42%" },
  // Reais da casa que ainda não eram herói (fatia 1 de fotos por tela).
  "reuniao-noite": { src: "/images/geef/reuniao-noite.jpg", position: "center 45%" },
  "reuniao-luz": { src: "/images/geef/reuniao-luz.jpg", position: "center 35%" },
  // Editoriais genéricas, aprovadas por Jean em 26/12/2026 para herói
  // até haver foto real da casa para essas telas.
  "historia-estudo": { src: "/images/editorial/historia-estudo.jpg", position: "center 40%" },
  "missao-luz": { src: "/images/editorial/missao-luz.jpg", position: "center 30%" },
  "valores-fraternidade": { src: "/images/editorial/valores-fraternidade.jpg", position: "center 45%" },
  "hero-casa": { src: "/images/editorial/hero-casa.jpg", position: "center 40%" },
};

/** Foto própria por slug de conteúdo (ContentPageView). */
export const HERO_IMAGE_POR_SLUG: Record<string, HeroImageKey> = {
  "quem-somos": "reuniao-luz",
  "evangelho-no-lar": "valores-fraternidade",
};

/**
 * Resolve a foto do herói de uma tela de conteúdo. Slug com foto
 * própria usa o mapa; os demais mantêm a regra anterior (participe→
 * ação, atividades/estudos/agenda/programação/leitura→salão, resto→
 * fachada), então nenhuma tela sem foto nova muda. Slug desconhecido
 * nunca quebra: cai em fachada.
 */
export function resolveHeroImage(slug: string): HeroImageKey {
  const propria = HERO_IMAGE_POR_SLUG[slug];
  if (propria) return propria;
  if (slug.startsWith("participe")) return "acao";
  if (
    slug === "atividades" ||
    slug === "estudos" ||
    slug === "agenda" ||
    slug === "programacao" ||
    slug === "reuniao-publica-leitura"
  ) {
    return "salao";
  }
  return "fachada";
}

/** Mídia de uma chave; chave inválida em runtime cai em fachada. */
export function heroImageMedia(key: HeroImageKey): { src: string; position: string } {
  return HERO_IMAGE_MAP[key] ?? HERO_IMAGE_MAP.fachada;
}
