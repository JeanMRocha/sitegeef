/**
 * Estatísticas dinâmicas da Minha Área (print de Jean, 27/12/2026):
 * "dinamizar estatísticas para não ficar apertado, não preciso ver
 * tudo ao mesmo tempo".
 *
 * Regra única, pura e testável: destaque só para o que tem número
 * ou pendência (ex.: empréstimo vencido); indicador zerado fica
 * recolhido no expansível "ver todos". Nenhum dado some — só não
 * aparece tudo espremido na primeira tela.
 *
 * Carrossel (Jean, 27/12/2026): "efeito de carrossel onde pode ser
 * 1 por vez, muda para um tempo e depois muda" — os destaques
 * passam 1 por vez, trocando sozinhos a cada
 * CARROSSEL_INTERVALO_MS. A rotação/pausa é regra pura aqui; o
 * componente só executa (timer, toque, foco, reduced-motion).
 */

export type IndicadorArea = {
  /** Âncora da seção na própria página (ex.: "#biblioteca"). */
  href: string;
  label: string;
  note: string;
  value: number;
  /** Pendência que pede atenção mesmo com número pequeno (vencido). */
  pendencia?: boolean;
};

export type ResumoArea = {
  /** Com número ou pendência: carrossel de 1 cápsula larga por vez. */
  destaques: IndicadorArea[];
  /** Zerados: recolhidos no expansível, grade larga ao abrir. */
  recolhidos: IndicadorArea[];
};

export function selecionarIndicadores(indicadores: IndicadorArea[]): ResumoArea {
  const destaques = indicadores.filter((item) => item.value > 0 || item.pendencia);
  const recolhidos = indicadores.filter((item) => !(item.value > 0 || item.pendencia));
  // Pendência primeiro: é o que pede ação, não o maior número.
  destaques.sort((a, b) => Number(b.pendencia ?? false) - Number(a.pendencia ?? false));
  return { destaques, recolhidos };
}

/** Tempo de cada indicador no carrossel antes de trocar sozinho. */
export const CARROSSEL_INTERVALO_MS = 4000;

/** Próximo índice do carrossel, girando nas pontas (direção ±1). */
export function proximoIndice(atual: number, total: number, direcao: 1 | -1 = 1): number {
  if (total <= 1) return 0;
  return (((atual + direcao) % total) + total) % total;
}

export type EstadoCarrossel = {
  total: number;
  /** Pausado por toque/foco/segurar, botão de pausa ou aba oculta. */
  pausado: boolean;
  /** prefers-reduced-motion: nunca troca sozinho, só manual. */
  movimentoReduzido: boolean;
};

/** Troca automática só com 2+ indicadores, sem pausa e sem reduced-motion. */
export function deveAvancarAutomatico(estado: EstadoCarrossel): boolean {
  return estado.total > 1 && !estado.pausado && !estado.movimentoReduzido;
}
