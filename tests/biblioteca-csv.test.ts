import { describe, expect, it } from 'vitest';
import { escapeBibliotecaCsvCell, parseBibliotecaCsv, serializeBibliotecaCsv, validateBibliotecaImportCsv } from '@/lib/biblioteca/csv';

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

  it('lê o CSV exportado preservando vírgulas, aspas, BOM e linhas CRLF', () => {
    const csv = serializeBibliotecaCsv([['titulo', 'autores', 'editora', 'isbn', 'assunto', 'sinopse', 'publico'], ['Livro, "QA"', 'Equipe', 'Editora', '', 'Assunto', 'Texto\ncom linha', 'Adulto']]);
    expect(parseBibliotecaCsv(csv)[1]).toEqual(['Livro, "QA"', 'Equipe', 'Editora', '', 'Assunto', 'Texto\ncom linha', 'Adulto']);
  });

  it('valida campos obrigatórios e rejeita identidade repetida no arquivo', () => {
    const header = 'titulo,autores,editora,isbn,assunto,sinopse,publico\r\n';
    expect(validateBibliotecaImportCsv(`${header}Obra,Autora,,,,,`)).toHaveLength(1);
    expect(() => validateBibliotecaImportCsv(`${header}Obra,Autora,,,,,\r\nObra,Autora,,,,,`)).toThrow('Obras repetidas');
    expect(() => validateBibliotecaImportCsv('titulo,autores\r\nObra,Autora')).toThrow('Cabeçalho inválido');
  });
});
