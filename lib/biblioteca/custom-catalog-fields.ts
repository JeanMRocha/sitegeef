export const customCatalogFieldTypes = ['texto', 'numero', 'data', 'url', 'selecao', 'booleano'] as const;
export type CustomCatalogFieldType = typeof customCatalogFieldTypes[number];

export type CustomCatalogField = {
  id: string;
  nome: string;
  tipo: CustomCatalogFieldType;
  opcoes: string[];
  exibir_no_opac: boolean;
  ativo: boolean;
  ordem: number;
};

export function parseCustomCatalogFieldDefinition(input: {
  nome: string;
  tipo: string;
  opcoes?: string;
  exibir_no_opac?: boolean;
}) {
  const nome = input.nome.trim();
  if (nome.length < 2 || nome.length > 120) throw new Error('O nome do campo deve ter entre 2 e 120 caracteres.');
  if (!customCatalogFieldTypes.includes(input.tipo as CustomCatalogFieldType)) throw new Error('Selecione um tipo de campo válido.');
  const tipo = input.tipo as CustomCatalogFieldType;
  const opcoes = tipo === 'selecao'
    ? [...new Set((input.opcoes ?? '').split(/\r?\n/).map((value) => value.trim()).filter(Boolean))]
    : [];
  if (tipo === 'selecao' && (opcoes.length < 2 || opcoes.length > 50 || opcoes.some((value) => value.length > 120))) {
    throw new Error('Uma lista de seleção precisa de 2 a 50 opções, cada uma com até 120 caracteres.');
  }
  return { nome, tipo, opcoes, exibir_no_opac: input.exibir_no_opac ?? true };
}

export function validateCustomCatalogFieldValue(type: CustomCatalogFieldType, value: string, options: string[] = []) {
  const normalized = value.trim();
  if (!normalized) return '';
  if (normalized.length > (type === 'texto' ? 500 : 1000)) throw new Error('O valor ultrapassa o limite permitido para o campo.');
  if (type === 'numero' && !/^-?\d{1,15}(?:\.\d{1,6})?$/.test(normalized)) throw new Error('Informe um número válido.');
  if (type === 'data') {
    const parsed = new Date(`${normalized}T00:00:00.000Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized) || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== normalized) {
      throw new Error('Informe uma data válida no formato AAAA-MM-DD.');
    }
  }
  if (type === 'url') {
    let parsed: URL;
    try { parsed = new URL(normalized); } catch { throw new Error('Informe uma URL válida.'); }
    if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('Campos URL aceitam somente HTTP ou HTTPS.');
  }
  if (type === 'selecao' && !options.includes(normalized)) throw new Error('Selecione uma opção cadastrada.');
  if (type === 'booleano' && normalized !== 'true' && normalized !== 'false') throw new Error('Selecione Sim ou Não.');
  return normalized;
}
