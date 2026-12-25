import { describe, expect, it } from 'vitest';
import { normalizeBibliotecaReportDatasets, normalizeBibliotecaReportMetrics, parseBibliotecaReportDatasets, parseBibliotecaReportMetrics } from '@/lib/biblioteca/report-datasets';

describe('datasets dos relatórios da Biblioteca', () => {
  it('mantém todos os conjuntos para definições antigas sem seleção', () => {
    expect(normalizeBibliotecaReportDatasets(undefined)).toEqual(['acervo', 'gerais', 'atrasados', 'abertos', 'tendencias', 'associacao', 'financeiro', 'inventario', 'seriados', 'aquisicoes']);
  });

  it('remove valores inválidos e duplicados da composição', () => {
    expect(normalizeBibliotecaReportDatasets(['gerais', 'gerais', 'x', 'abertos'])).toEqual(['gerais', 'abertos']);
  });

  it('interpreta a composição serializada na URL', () => {
    expect(parseBibliotecaReportDatasets('acervo,atrasados')).toEqual(['acervo', 'atrasados']);
    expect(parseBibliotecaReportDatasets('associacao')).toEqual(['associacao']);
    expect(parseBibliotecaReportDatasets('financeiro')).toEqual(['financeiro']);
    expect(parseBibliotecaReportDatasets('inventario')).toEqual(['inventario']);
    expect(parseBibliotecaReportDatasets('seriados')).toEqual(['seriados']);
    expect(parseBibliotecaReportDatasets('aquisicoes')).toEqual(['aquisicoes']);
  });

  it('usa um dataset seguro quando a seleção enviada está vazia ou inválida', () => {
    expect(parseBibliotecaReportDatasets('')).toEqual(['acervo', 'gerais', 'atrasados', 'abertos', 'tendencias', 'associacao', 'financeiro', 'inventario', 'seriados', 'aquisicoes']);
    expect(normalizeBibliotecaReportDatasets(['not-allowed'])).toEqual(['acervo']);
  });

  it('normaliza métricas antigas, repetidas e desconhecidas', () => {
    expect(normalizeBibliotecaReportMetrics(undefined)).toHaveLength(14);
    expect(normalizeBibliotecaReportMetrics(['obrasAtivas', 'obrasAtivas', 'fora'])).toEqual(['obrasAtivas']);
    expect(normalizeBibliotecaReportMetrics(['fora'])).toEqual([]);
    expect(parseBibliotecaReportMetrics('obrasAtivas,multasPendentes')).toEqual(['obrasAtivas', 'multasPendentes']);
    expect(parseBibliotecaReportMetrics('')).toEqual([]);
    expect(parseBibliotecaReportMetrics(undefined)).toHaveLength(14);
  });
});
