export const BIBLIOTECA_INVENTORY_CODE_LIST_MAX = 5000;

export function parseBibliotecaInventoryCodeList(input: string): string[] {
  const lines = input.replace(/^\uFEFF/, '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (lines.length < 1 || lines.length > BIBLIOTECA_INVENTORY_CODE_LIST_MAX) {
    throw new Error(`A lista deve conter de 1 a ${BIBLIOTECA_INVENTORY_CODE_LIST_MAX} códigos.`);
  }
  return lines.map((line, index) => {
    const code = line.replace(/^"|"$/g, '').trim();
    if (!code || code.length > 120 || /[,;\t]/.test(code)) {
      throw new Error(`Linha ${index + 1}: use somente um código de até 120 caracteres por linha.`);
    }
    return code;
  });
}
