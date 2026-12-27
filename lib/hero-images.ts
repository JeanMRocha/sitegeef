/**
 * Fonte única das fotos de herói das telas públicas.
 *
 * Foto é dado por tela, não variante: cada chave aponta para um
 * arquivo em public/images/ (reais da casa em geef/, editoriais
 * aprovadas por Jean em 26/12/2026 em editorial/) e seu ponto focal.
 * As chaves de assunto (avisos, leitura, ...) usam por ora imagens
 * geradas provisórias (arquivos gerada-*.jpg, autorizadas por Jean em
 * 26/12/2026 para dar o efeito final); quando a foto real do Drive
 * chegar, troca só o arquivo/src — a chave e as telas não mudam.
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
  | "hero-casa"
  // Assuntos com imagem gerada provisória (fatia fotos geradas).
  | "avisos"
  | "leitura"
  | "programacao"
  | "atividades"
  | "estudos"
  | "evangelizacao"
  | "atendimento-fraterno"
  | "participe"
  | "participe-doacoes"
  | "voluntariado"
  | "doacoes"
  | "ao-vivo"
  | "legais"
  // Fatia 2 do menu: foto de assunto nas telas que faltavam.
  | "agenda"
  | "livro-detalhe"
  | "guia-evangelho";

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
  // Geradas provisórias por assunto (26/12/2026): substituir pela foto
  // real do Drive mantendo a chave; ver docs/QA_FOTOS_GERADAS_2026-12-26.md.
  avisos: { src: "/images/geef/gerada-avisos.jpg", position: "center 45%" },
  leitura: { src: "/images/geef/gerada-leitura.jpg", position: "center 45%" },
  programacao: { src: "/images/geef/gerada-programacao.jpg", position: "center 45%" },
  atividades: { src: "/images/geef/gerada-atividades.jpg", position: "center 45%" },
  estudos: { src: "/images/geef/gerada-estudos.jpg", position: "center 45%" },
  evangelizacao: { src: "/images/geef/gerada-evangelizacao.jpg", position: "center 45%" },
  "atendimento-fraterno": { src: "/images/geef/gerada-atendimento-fraterno.jpg", position: "center 45%" },
  participe: { src: "/images/geef/gerada-participe.jpg", position: "center 45%" },
  "participe-doacoes": { src: "/images/geef/gerada-participe-doacoes.jpg", position: "center 45%" },
  voluntariado: { src: "/images/geef/gerada-voluntariado.jpg", position: "center 45%" },
  doacoes: { src: "/images/geef/gerada-doacoes.jpg", position: "center 45%" },
  "ao-vivo": { src: "/images/geef/gerada-ao-vivo.jpg", position: "center 45%" },
  // As três legais dividem uma foto só (decisão registrada no levantamento).
  legais: { src: "/images/geef/gerada-legais.jpg", position: "center 45%" },
  // Fatia 2 do menu (26/12/2026): geradas provisórias por assunto,
  // mesmo padrão das anteriores; foto real troca só o arquivo.
  agenda: { src: "/images/geef/gerada-agenda.jpg", position: "center 45%" },
  "livro-detalhe": { src: "/images/geef/gerada-livro-detalhe.jpg", position: "center 45%" },
  "guia-evangelho": { src: "/images/geef/gerada-guia-evangelho.jpg", position: "center 45%" },
};

/** Foto própria por slug de conteúdo (ContentPageView). */
export const HERO_IMAGE_POR_SLUG: Record<string, HeroImageKey> = {
  "quem-somos": "reuniao-luz",
  "evangelho-no-lar": "valores-fraternidade",
  // Fatia fotos geradas: foto própria por assunto nas 14 telas de
  // conteúdo que faltavam (avisos é tela direta, passa a chave).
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
  // Agenda é slug especial (AgendaView direta), mas a foto própria
  // fica registrada aqui como nas demais telas de conteúdo.
  agenda: "agenda",
};

/**
 * Resolve a foto do herói de uma tela de conteúdo. Slug com foto
 * própria usa o mapa; os demais mantêm a regra anterior (participe→
 * ação, resto→fachada), então nenhuma tela sem foto
 * própria muda. Slug desconhecido
 * nunca quebra: cai em fachada.
 */
export function resolveHeroImage(slug: string): HeroImageKey {
  const propria = HERO_IMAGE_POR_SLUG[slug];
  if (propria) return propria;
  if (slug.startsWith("participe")) return "acao";
  if (
    slug === "atividades" ||
    slug === "estudos" ||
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
