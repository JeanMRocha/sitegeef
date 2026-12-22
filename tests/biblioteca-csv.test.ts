import { describe, expect, it } from 'vitest';
import { escapeBibliotecaCsvCell, serializeBibliotecaCsv } from '@/lib/biblioteca/csv';

describe('exportação CSV do catálogo', () => {
  it('escapa aspas e separadores sem quebrar a célula', () => {
    expect(escapeBibliotecaCsvCell('Livro, "QA"')).toBe('"Livro, ""QA"""');
  });

  it.each(['=1+1', '+SUM(A1:A2)', '-1+2', '@command', '\tvalor'])('neutraliza fórmula de planilha iniciada por %s', (value) => {
    expect(escapeBibliotecaCsvCell(value)).toBe(`"'${value}"`);
  });

  it('gera CSV UTF-8 com BOM e finais de linha CRLF', () => {
    expect(serializeBibliotecaCsv([['titulo', 'autor'], ['Livro', 'Equipe QA']]))
      .toBe('\uFEFF"titulo","autor"\r\n"Livro","Equipe QA"');
  });
});
