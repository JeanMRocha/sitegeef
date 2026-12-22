import { parseBibliotecaCsv } from '@/lib/biblioteca/csv';

export type BibliotecaAssociationImportRow = {
  linha: number;
  email: string;
  inicio_em: string;
  fim_em: string | null;
  status_associacao: 'ativo' | 'suspenso';
};

function parseDate(value: string, key: string, linha: number, required: boolean) {
  const date = value.trim();
  if (!date && !required) return null;
  const parsed = new Date(`${date}T00:00:00.000Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    throw new Error(`Linha ${linha}: ${key} precisa usar uma data válida no formato AAAA-MM-DD.`);
  }
  return date;
}

export function validateBibliotecaAssociationImportCsv(input: string): BibliotecaAssociationImportRow[] {
  const rows = parseBibliotecaCsv(input);
  const headers = rows.shift()?.map((header) => header.trim().toLowerCase()) ?? [];
  const emailHeader = headers.includes('member_email') ? 'member_email' : 'email';
  const startHeader = headers.includes('register_date') ? 'register_date' : 'inicio_em';
  const endHeader = headers.includes('expire_date') ? 'expire_date' : 'fim_em';
  if (!headers.includes(emailHeader) || !headers.includes(startHeader)) {
    throw new Error('Cabeçalho inválido. Use member_email, register_date e expire_date do SLiMS ou email, inicio_em e fim_em do GEEF.');
  }
  if (new Set(headers).size !== headers.length) throw new Error('CSV contém nomes de coluna repetidos.');
  const positions = Object.fromEntries(headers.map((header, index) => [header, index]));
  const records = rows.filter((values) => values.some((value) => value.trim())).map((values, index) => {
    const linha = index + 2;
    const get = (key: string) => values[positions[key]]?.trim() ?? '';
    const email = get(emailHeader).toLowerCase();
    if (!email || email.length > 254 || !/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(email)) {
      throw new Error(`Linha ${linha}: informe um e-mail válido para localizar a pessoa GEEF.`);
    }
    const inicio_em = parseDate(get(startHeader), startHeader, linha, true)!;
    const fim_em = parseDate(get(endHeader), endHeader, linha, false);
    if (fim_em && fim_em < inicio_em) throw new Error(`Linha ${linha}: fim da vigência não pode ser anterior ao início.`);
    const pending = get('is_pending');
    if (pending && pending !== '0' && pending !== '1') {
      throw new Error(`Linha ${linha}: is_pending do SLiMS deve ser 0 ou 1.`);
    }
    const status_associacao: BibliotecaAssociationImportRow['status_associacao'] = pending === '1' ? 'suspenso' : 'ativo';
    return { linha, email, inicio_em, fim_em, status_associacao };
  });
  if (records.length < 1 || records.length > 500) throw new Error('O arquivo deve conter de 1 a 500 associados.');
  const seen = new Set<string>();
  for (const record of records) {
    if (seen.has(record.email)) throw new Error(`E-mail repetido no arquivo na linha ${record.linha}.`);
    seen.add(record.email);
  }
  return records;
}
