import { describe, expect, it } from 'vitest';
import { calculateBibliotecaReportFormulas, evaluateBibliotecaReportFormula, normalizeBibliotecaReportFormulas } from '@/lib/biblioteca/report-formulas';

describe('fórmulas configuráveis dos relatórios da Biblioteca', () => {
  const values = { exemplaresTotal: 12, exemplaresDisponiveis: 9, emprestimosAbertosCount: 4 } as const;

  it('avalia operações respeitando precedência e parênteses', () => {
    expect(evaluateBibliotecaReportFormula('(exemplaresDisponiveis / exemplaresTotal) * 100', values)).toBe(75);
    expect(evaluateBibliotecaReportFormula('exemplaresTotal + emprestimosAbertosCount * 2', values)).toBe(20);
  });

  it('nega nomes de métricas desconhecidos, sintaxe executável, divisão por zero e excesso de tamanho', () => {
    expect(() => evaluateBibliotecaReportFormula('process.exit(1)', values)).toThrow();
    expect(() => evaluateBibliotecaReportFormula('exemplaresTotal / 0', values)).toThrow(/zero/i);
    expect(() => evaluateBibliotecaReportFormula('x'.repeat(201), values)).toThrow(/200 caracteres/i);
    expect(normalizeBibliotecaReportFormulas([{ nome: 'SQL', expressao: 'select 1' }])).toEqual([]);
  });

  it('limita a cinco expressões válidas e descarta fórmula acima do limite', () => {
    const formulas = normalizeBibliotecaReportFormulas(Array.from({ length: 7 }, (_, index) => ({ nome: `Fórmula ${index}`, expressao: 'exemplaresTotal + 1' })));
    expect(formulas).toHaveLength(5);
    expect(normalizeBibliotecaReportFormulas([{ nome: 'Longa', expressao: '1+'.repeat(101) }])).toEqual([]);
    expect(calculateBibliotecaReportFormulas([{ nome: 'Percentual', expressao: 'exemplaresDisponiveis / 0' }], values)).toEqual([]);
  });
});
