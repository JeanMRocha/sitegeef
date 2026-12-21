export type BibliotecaReportDerivedMetricInput = {
  exemplaresTotal: number;
  exemplaresDisponiveis: number;
  exemplaresReservados: number;
  emprestimosAbertosCount: number;
  emprestimosAtrasadosCount: number;
};

function percentage(numerator: number, denominator: number) {
  return denominator > 0 ? Number(((numerator / denominator) * 100).toFixed(1)) : 0;
}

export function deriveBibliotecaReportMetrics(input: BibliotecaReportDerivedMetricInput) {
  return {
    disponibilidadePercentual: percentage(input.exemplaresDisponiveis, input.exemplaresTotal),
    reservasPercentual: percentage(input.exemplaresReservados, input.exemplaresTotal),
    atrasoPercentual: percentage(input.emprestimosAtrasadosCount, input.emprestimosAbertosCount),
  };
}
