import { describe, expect, it } from 'vitest';
import { parseCustomCatalogFieldDefinition, validateCustomCatalogFieldValue } from '@/lib/biblioteca/custom-catalog-fields';

describe('campos bibliográficos personalizados', () => {
  it('normaliza opções de lista sem duplicatas nem linhas vazias', () => {
    expect(parseCustomCatalogFieldDefinition({ nome: '  Idioma original  ', tipo: 'selecao', opcoes: 'Português\n\nInglês\nPortuguês' })).toEqual({
      nome: 'Idioma original', tipo: 'selecao', opcoes: ['Português', 'Inglês'], exibir_no_opac: true,
    });
  });

  it('exige ao menos duas opções para uma lista', () => {
    expect(() => parseCustomCatalogFieldDefinition({ nome: 'Grupo', tipo: 'selecao', opcoes: 'Apenas um' })).toThrow('2 a 50 opções');
  });

  it('valida tipos escalares, URLs, datas e opções no valor', () => {
    expect(validateCustomCatalogFieldValue('numero', '-12.5')).toBe('-12.5');
    expect(validateCustomCatalogFieldValue('data', '2024-02-29')).toBe('2024-02-29');
    expect(validateCustomCatalogFieldValue('url', 'https://example.org/item')).toBe('https://example.org/item');
    expect(validateCustomCatalogFieldValue('selecao', 'Inglês', ['Português', 'Inglês'])).toBe('Inglês');
    expect(validateCustomCatalogFieldValue('booleano', 'false')).toBe('false');
    expect(() => validateCustomCatalogFieldValue('data', '2025-02-29')).toThrow('data válida');
    expect(() => validateCustomCatalogFieldValue('url', 'javascript:alert(1)')).toThrow('HTTP ou HTTPS');
    expect(() => validateCustomCatalogFieldValue('selecao', 'Outra', ['A', 'B'])).toThrow('opção cadastrada');
  });
});
