import { describe, expect, it } from 'vitest';
import { bibliotecaReportBreakdowns, parseBibliotecaReportBreakdown } from '@/lib/biblioteca/report-breakdowns';

describe('dimensões de agregação dos relatórios da Biblioteca', () => {
  it('aceita somente dimensões catalogadas', () => {
    expect(bibliotecaReportBreakdowns.map((item) => item.id)).toEqual([
      'assunto', 'tipo_material', 'colecao', 'idioma', 'serie', 'localizacao', 'situacao',
    ]);
    expect(parseBibliotecaReportBreakdown('idioma')).toBe('idioma');
    expect(parseBibliotecaReportBreakdown('service_role')).toBeNull();
    expect(parseBibliotecaReportBreakdown(['serie'])).toBeNull();
  });
});
