/**
 * Compatibilidade: a regra do carrossel nasceu aqui (Minha Área,
 * 27/12/2026) e foi generalizada para a base compartilhada
 * `lib/carrossel-indicadores.ts` no corte do Dashboard admin,
 * para não duplicar. Este módulo só reexporta com os nomes que
 * a Minha Área e seus testes já usam.
 */
export {
  CARROSSEL_INTERVALO_MS,
  deveAvancarAutomatico,
  proximoIndice,
  selecionarIndicadores,
  type EstadoCarrossel,
  type IndicadorCarrossel as IndicadorArea,
  type ResumoIndicadores as ResumoArea,
} from "@/lib/carrossel-indicadores";
