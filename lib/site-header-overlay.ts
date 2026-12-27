/**
 * Cabeçalho sobre a foto (Home + Quem Somos; fatia 1a: notícias,
 * reunião pública, contato, institucional e livros; fatia 1b: restante
 * das públicas com herói fotográfico, incl. slugs de conteúdo;
 * fatia 2 do menu: agenda, detalhe do livro e guia do Evangelho
 * no Lar, com foto de assunto provisória — decisão de Jean).
 *
 * Fonte única de verdade do opt-in e dos estados: o componente só lê daqui,
 * o CSS só reage às classes. Replicar para outra tela = adicionar a rota
 * aqui depois de conferir a foto dela (ver
 * docs/CABECALHO_TRANSPARENTE_ESPECIFICACAO.md).
 *
 * Valores de protótipo (a validar visualmente, não são fato de design):
 * limiar de rolagem e histerese abaixo.
 */

/** Rotas com herói fotográfico aprovadas (foto conferida por tela). */
export const ROTAS_CABECALHO_SOBRE_FOTO = [
  "/",
  "/quem-somos",
  // Fatia 1a (26/12/2026): herói compacto com foto nas cinco.
  "/noticias",
  "/reuniao-publica",
  "/contato",
  "/institucional",
  "/biblioteca/livros",
  // Fatia 1b (26/12/2026): herói fotográfico conferido por tela.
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
  // Aliases de tela migrada (print de Jean, 26/12/2026): mesma foto
  // e mesmo herói da tela original, cabeçalho transparente também.
  "/reuniao-publica/escalas",
  "/reuniao-publica/programacao",
  // Login compacto (print de Jean, 26/12/2026): a foto da fachada já
  // é o fundo da tela; cabeçalho transparente sobre ela, sem faixa clara.
  "/login",
  // Fatia 2 do menu (26/12/2026): foto de assunto provisória.
  "/agenda",
  "/evangelho-no-lar/guia",
  // Área interna (27/12/2026): foto discreta da sede nas duas.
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
 * Prefixos com cabeçalho sobre foto (rota dinâmica): detalhe do
 * livro é /biblioteca/livros/[id]. Prefixo termina em "/" para
 * não casar rota irmã (mesmo desenho de lib/menu-icones.ts).
 */
export const PREFIXOS_CABECALHO_SOBRE_FOTO = ["/biblioteca/livros/"] as const;

/** Rolagem (px) a partir da qual o fundo entra. Protótipo: 24. */
export const LIMIAR_ROLAGEM_FUNDO_PX = 24;

/** Abaixo disto (px), voltando ao topo, o estado sobre-foto retorna. */
export const LIMIAR_RETORNO_TOPO_PX = 8;

export type EstadoCabecalho = "sobre-foto" | "rolado" | "sem-foto";

export function rotaTemCabecalhoSobreFoto(pathname: string | null): boolean {
  if (!pathname) return false;
  if ((ROTAS_CABECALHO_SOBRE_FOTO as readonly string[]).includes(pathname)) return true;
  return PREFIXOS_CABECALHO_SOBRE_FOTO.some((prefixo) => pathname.startsWith(prefixo));
}

/**
 * Estado visual do cabeçalho.
 * - Sem opt-in (demais telas e admin, que nem renderiza o header): "sem-foto",
 *   comportamento atual intocado.
 * - Menu aberto sustenta o fundo ("rolado") para o painel não flutuar solto.
 * - Histerese entre os limiares evita piscada em rolagem curta.
 */
export function resolverEstadoCabecalho(input: {
  pathname: string | null;
  scrollY: number;
  menuAberto: boolean;
  estadoAnterior?: EstadoCabecalho;
}): EstadoCabecalho {
  if (!rotaTemCabecalhoSobreFoto(input.pathname)) return "sem-foto";
  if (input.menuAberto) return "rolado";
  if (input.scrollY > LIMIAR_ROLAGEM_FUNDO_PX) return "rolado";
  if (input.scrollY <= LIMIAR_RETORNO_TOPO_PX) return "sobre-foto";
  return input.estadoAnterior === "rolado" ? "rolado" : "sobre-foto";
}
