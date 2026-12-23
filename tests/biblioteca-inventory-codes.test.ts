import { describe, expect, it } from 'vitest';
import { BIBLIOTECA_INVENTORY_CODE_LIST_MAX, parseBibliotecaInventoryCodeList } from '@/lib/biblioteca/inventory-codes';

describe('lista de códigos de inventário', () => {
  it('normaliza BOM, finais de linha, espaços e linhas vazias', () => {
    expect(parseBibliotecaInventoryCodeList('\uFEFF QA-1 \r\n\r\n"QA-2"\n')).toEqual(['QA-1', 'QA-2']);
  });

  it('ignora o cabeçalho CSV opcional codigo', () => {
    expect(parseBibliotecaInventoryCodeList('codigo\r\nQA-1\r\nQA-2')).toEqual(['QA-1', 'QA-2']);
  });

  it('preserva repetidos para a RPC contabilizar sem duplicar conferências', () => {
    expect(parseBibliotecaInventoryCodeList('QA-1\nQA-1')).toEqual(['QA-1', 'QA-1']);
  });

  it('recusa arquivo vazio e coluna com delimitadores', () => {
    expect(() => parseBibliotecaInventoryCodeList(' \n')).toThrow('de 1 a 5000 códigos');
    expect(() => parseBibliotecaInventoryCodeList('QA-1,QA-2')).toThrow('um código de até 120 caracteres por linha');
  });

  it('recusa aspas sem par e delimitadores dentro de código entre aspas', () => {
    expect(() => parseBibliotecaInventoryCodeList('"QA-1')).toThrow('aspas CSV sem fechamento');
    expect(() => parseBibliotecaInventoryCodeList('"codigo"\n"QA,1"')).toThrow('um código de até 120 caracteres por linha');
  });

  it('limita código individual e número de linhas', () => {
    expect(() => parseBibliotecaInventoryCodeList('x'.repeat(121))).toThrow('um código de até 120 caracteres por linha');
    expect(() => parseBibliotecaInventoryCodeList(Array(BIBLIOTECA_INVENTORY_CODE_LIST_MAX + 1).fill('QA').join('\n'))).toThrow('de 1 a 5000 códigos');
    expect(() => parseBibliotecaInventoryCodeList(`codigo\n${Array(BIBLIOTECA_INVENTORY_CODE_LIST_MAX + 1).fill('QA').join('\n')}`)).toThrow('além do cabeçalho opcional');
  });
});
