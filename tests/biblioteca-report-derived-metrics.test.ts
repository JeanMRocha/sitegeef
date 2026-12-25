import { describe, expect, it } from 'vitest';
import { deriveBibliotecaReportMetrics } from '@/lib/biblioteca/report-derived-metrics';

describe('métricas derivadas dos relatórios da Biblioteca', () => {
  it('calcula percentuais do acervo e da circulação com uma casa decimal', () => {
    expect(deriveBibliotecaReportMetrics({
      exemplaresTotal: 7,
      exemplaresDisponiveis: 4,
      exemplaresReservados: 1,
      emprestimosAbertosCount: 6,
      emprestimosAtrasadosCount: 2,
    })).toEqual({
      disponibilidadePercentual: 57.1,
      reservasPercentual: 14.3,
      atrasoPercentual: 33.3,
    });
  });

  it('retorna zero quando o conjunto não tem denominador', () => {
    expect(deriveBibliotecaReportMetrics({
      exemplaresTotal: 0,
      exemplaresDisponiveis: 0,
      exemplaresReservados: 0,
      emprestimosAbertosCount: 0,
      emprestimosAtrasadosCount: 0,
    })).toEqual({
      disponibilidadePercentual: 0,
      reservasPercentual: 0,
      atrasoPercentual: 0,
    });
  });
});
