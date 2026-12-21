import { describe, expect, it } from 'vitest';
import { normalizeBibliotecaReportDatasets, parseBibliotecaReportDatasets } from '@/lib/biblioteca/report-datasets';

describe('datasets dos relatórios da Biblioteca', () => {
  it('mantém todos os conjuntos para definições antigas sem seleção', () => {
    expect(normalizeBibliotecaReportDatasets(undefined)).toEqual(['acervo', 'gerais', 'atrasados', 'abertos']);
  });

  it('remove valores inválidos e duplicados da composição', () => {
    expect(normalizeBibliotecaReportDatasets(['gerais', 'gerais', 'x', 'abertos'])).toEqual(['gerais', 'abertos']);
  });

  it('interpreta a composição serializada na URL', () => {
    expect(parseBibliotecaReportDatasets('acervo,atrasados')).toEqual(['acervo', 'atrasados']);
  });

  it('usa um dataset seguro quando a seleção enviada está vazia ou inválida', () => {
    expect(parseBibliotecaReportDatasets('')).toEqual(['acervo', 'gerais', 'atrasados', 'abertos']);
    expect(normalizeBibliotecaReportDatasets(['not-allowed'])).toEqual(['acervo']);
  });
});
