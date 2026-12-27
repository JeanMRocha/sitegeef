/**
 * Menu de ícones em duas linhas (ícone em cápsula de vidro + rótulo):
 * padrão visual único de navegação rápida, decisão de Jean em 26/12/2026.
 *
 * Fonte única de verdade de ONDE o menu de ícones substitui as abas de
 * palavras: o componente (components/menu-icones.tsx) lê os itens de
 * lib/public-nav.ts, e o cabeçalho lê daqui para não renderizar as abas
 * de contexto nas telas já migradas. Nenhuma tela cria variante própria:
 * migrar uma tela = adicionar a rota aqui + montar <MenuIcones> no herói
 * dela (posicao="topo" quando não há frase/subtítulo, como em Quem Somos).
 *
 * Base pensada para TODAS as telas, em fatias revisáveis:
 * 1. Home + Quem Somos (PR #43);
 * 2. públicas com foto: fatia 1a (notícias, reunião pública, contato,
 *    institucional, livros) e fatia 1b nesta PR (restante com foto:
 *    estatuto, identidade visual, escalas, avisos, leitura,
 *    participe/*, programação e slugs de conteúdo);
 * 3. públicas que faltavam (fatia 2, nesta PR): foto de assunto
 *    provisória por tela (decisão de Jean em 26/12/2026, em vez de
 *    menu com fundo) e mesma base completa das demais;
 * 4. Minha Área/perfil: mesmo menu, resolvendo o mobile (E3) na origem;
 * 5. admin: mesma base de ícones/estado ativo no shell, sem foto.
 * Telas especiais (músicas de palco, login) só entram com desenho próprio
 * aprovado, reusando esta base — nunca uma cópia dela.
 *
 * Breadcrumb: tela migrada NÃO tem breadcrumb ("Início / Quem somos") —
 * decisão de Jean em 26/12/2026: o menu de ícones é a navegação e o
 * título identifica a página. Quem renderiza breadcrumb consulta
 * rotaExibeBreadcrumb() aqui, nunca uma lista própria.
 */

/** Rotas já migradas para o menu de ícones (sem abas de palavras). */
export const ROTAS_MENU_ICONES = [
  "/",
  "/quem-somos",
  // Fatia 1a (26/12/2026): públicas com foto de maior uso.
  "/noticias",
  "/reuniao-publica",
  "/contato",
  "/institucional",
  "/biblioteca/livros",
  // Fatia 1b (26/12/2026): restante das públicas com herói fotográfico.
  // Slugs de conteúdo entram pela rota real; [slug] não tem lista própria.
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
  // Aliases que reexportam tela migrada (correção do print de Jean,
  // 26/12/2026: menu duplicado em /reuniao-publica/escalas — a tela
  // montava os ícones de /escalas, mas a rota não estava nas listas,
  // então o cabeçalho mantinha as abas de palavras por cima).
  "/reuniao-publica/escalas",
  "/reuniao-publica/programacao",
  // Login compacto (print de Jean, 26/12/2026): tela especial sobre a
  // foto da fachada; entra na base para o cabeçalho não renderizar as
  // abas de palavras e monta os ícones no topo da foto, acima do cartão.
  "/login",
  // Fatia 2 (26/12/2026): foto de assunto provisória por tela
  // (decisão de Jean, em vez de menu com fundo); herói compacto
  // para o conteúdo funcional não descer demais.
  "/agenda",
  "/evangelho-no-lar/guia",
  // Área interna (print de Jean, 27/12/2026): Minha Área e Perfil
  // na mesma base, foto discreta da sede, texto limpo e
  // estatísticas em carrossel (destaque só com número/pendência).
  "/minha-area",
  "/perfil",
  // Área do leitor (27/12/2026): última área logada na base;
  // /biblioteca/leitor reexporta /leitor (alias, mesmo desenho).
  "/leitor",
  "/leitor/historico",
  "/leitor/associacao",
  "/biblioteca/leitor",
] as const;

/**
 * Prefixos migrados (rota dinâmica): detalhe do livro é
 * /biblioteca/livros/[id] — a lista exata nunca casaria o id.
 * Prefixo sempre termina em "/" para não casar rota irmã.
 */
export const PREFIXOS_MENU_ICONES = ["/biblioteca/livros/"] as const;

export function rotaUsaMenuIcones(pathname: string | null): boolean {
  if (!pathname) return false;
  if ((ROTAS_MENU_ICONES as readonly string[]).includes(pathname)) return true;
  return PREFIXOS_MENU_ICONES.some((prefixo) => pathname.startsWith(prefixo));
}

/**
 * Breadcrumb só em tela ainda não migrada. Na migrada, o menu de ícones
 * é a navegação e o título é a identificação da página (Jean, 26/12/2026).
 */
export function rotaExibeBreadcrumb(pathname: string | null): boolean {
  return !rotaUsaMenuIcones(pathname);
}
