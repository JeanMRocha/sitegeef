/* Regra pura das tabelas do admin no celular (Jean, 27/12/2026).
   Fonte única da decisão cartão × rolagem: o realçador
   (components/admin/admin-tabelas-mobile.tsx) só aplica o que
   esta regra decide, lendo o cabeçalho da própria tabela —
   nenhuma tela precisa de data-label escrito à mão. */

export type ModoTabelaMobile = "cartao" | "rolagem";

/** Acima disto a comparação entre colunas importa mais que o
 *  cartão (relatórios numéricos largos): fica tabela rolável. */
export const MAX_COLUNAS_CARTAO = 7;

export type SinaisTabela = {
  /** Número de colunas do cabeçalho (thead th). */
  colunas: number;
  /** Dentro de relatório/impressão da biblioteca ou marcado
   *  explicitamente com data-tabela-mobile="rolagem". */
  relatorioOuMarcada: boolean;
  /** Alguma célula ocupa mais de uma coluna (colspan/rowspan)
   *  ou há tabela aninhada: cartão quebraria a leitura. */
  estruturaComplexa: boolean;
};

export function modoTabelaMobile(sinais: SinaisTabela): ModoTabelaMobile {
  if (sinais.relatorioOuMarcada) return "rolagem";
  if (sinais.estruturaComplexa) return "rolagem";
  if (sinais.colunas === 0 || sinais.colunas > MAX_COLUNAS_CARTAO) {
    return "rolagem";
  }
  return "cartao";
}

/** Rótulo do campo no cartão: texto do cabeçalho, limpo.
 *  Cabeçalho vazio (coluna de ação sem título) vira "Ação"
 *  só na última coluna; nas demais, sem rótulo inventado. */
export function rotuloColuna(
  textoCabecalho: string,
  indice: number,
  totalColunas: number,
): string {
  const limpo = textoCabecalho.replace(/\s+/g, " ").trim();
  if (limpo) return limpo;
  return indice === totalColunas - 1 ? "Ação" : "";
}
