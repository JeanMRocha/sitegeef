import { describe, expect, it } from 'vitest';
import { BibliotecaReportPdfLimitError, createBibliotecaReportPdf } from '@/lib/biblioteca/report-pdf';

describe('PDF de relatórios da Biblioteca', () => {
  it('gera PDF paginado com títulos e tabelas', async () => {
    const pdf = await createBibliotecaReportPdf({
      generatedAt: '23/12/2026 14:30',
      filters: ['Período: Todas a Todas', 'Localização: Todas'],
      sections: [{
        title: 'Indicadores da Biblioteca',
        columns: ['Indicador', 'Valor'],
        rows: [['Obras ativas', 24], ['Empréstimos atrasados', 2], ['Livro ⚠️ — edição de QA', 'ação']],
      }],
    });

    expect(pdf.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(pdf.subarray(-6).toString('ascii')).toContain('%%EOF');
    expect(pdf.length).toBeGreaterThan(500);
  });

  it('recusa mais de dez mil linhas antes de gerar o arquivo', async () => {
    await expect(createBibliotecaReportPdf({
      generatedAt: '23/12/2026 14:30',
      filters: [],
      sections: [{ title: 'Empréstimos', columns: ['Obra'], rows: Array.from({ length: 10_001 }, () => ['Título']) }],
    })).rejects.toBeInstanceOf(BibliotecaReportPdfLimitError);
  });
});
