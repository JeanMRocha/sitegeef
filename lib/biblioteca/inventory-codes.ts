export const BIBLIOTECA_INVENTORY_CODE_LIST_MAX = 5000;

export function parseBibliotecaInventoryCodeList(input: string): string[] {
  const lines = input.replace(/^\uFEFF/, '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const firstValue = lines[0]?.replace(/^"|"$/g, '').trim().toLocaleLowerCase('pt-BR');
  const hasHeader = firstValue === 'codigo';
  const records = hasHeader ? lines.slice(1) : lines;
  if (records.length < 1 || records.length > BIBLIOTECA_INVENTORY_CODE_LIST_MAX) {
    throw new Error(`A lista deve conter de 1 a ${BIBLIOTECA_INVENTORY_CODE_LIST_MAX} códigos${hasHeader ? ', além do cabeçalho opcional' : ''}.`);
  }
  return records.map((line, index) => {
    const isQuoted = line.startsWith('"') || line.endsWith('"');
    if (isQuoted && !(line.length >= 2 && line.startsWith('"') && line.endsWith('"'))) {
      throw new Error(`Linha ${index + 1 + Number(hasHeader)}: aspas CSV sem fechamento.`);
    }
    const code = (isQuoted ? line.slice(1, -1).replaceAll('""', '"') : line).trim();
    if (!code || code.length > 120 || /[,;\t"]/.test(code)) {
      throw new Error(`Linha ${index + 1 + Number(hasHeader)}: use somente um código de até 120 caracteres por linha.`);
    }
    return code;
  });
}
