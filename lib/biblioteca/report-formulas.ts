import { bibliotecaReportMetrics, type BibliotecaReportMetric } from '@/lib/biblioteca/report-datasets';

export type BibliotecaReportFormula = { nome: string; expressao: string };
export type BibliotecaReportFormulaResult = BibliotecaReportFormula & { valor: number | null; erro?: string };

const MAX_FORMULAS = 5;
const MAX_NAME_LENGTH = 50;
const MAX_EXPRESSION_LENGTH = 200;
const allowedMetrics = new Set<string>(bibliotecaReportMetrics.map(({ id }) => id));

export function normalizeBibliotecaReportFormulas(value: unknown): BibliotecaReportFormula[] {
  if (!Array.isArray(value)) return [];
  const result: BibliotecaReportFormula[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const row = item as Record<string, unknown>;
    const nome = typeof row.nome === 'string' ? row.nome.trim() : '';
    const expressao = typeof row.expressao === 'string' ? row.expressao.trim() : '';
    if (nome.length < 2 || nome.length > MAX_NAME_LENGTH || !expressao || expressao.length > MAX_EXPRESSION_LENGTH || result.length >= MAX_FORMULAS) continue;
    try {
      evaluateBibliotecaReportFormula(expressao, Object.fromEntries([...allowedMetrics].map((key) => [key, 1])) as Record<BibliotecaReportMetric, number>);
      result.push({ nome, expressao });
    } catch {
      continue;
    }
  }
  return result;
}

export function parseBibliotecaReportFormulas(value: unknown): BibliotecaReportFormula[] {
  if (typeof value === 'string') {
    if (value.length > 1500) return [];
    try { return normalizeBibliotecaReportFormulas(JSON.parse(value)); } catch { return []; }
  }
  return normalizeBibliotecaReportFormulas(value);
}

export function evaluateBibliotecaReportFormula(expression: string, values: Partial<Record<BibliotecaReportMetric, number>>): number {
  if (expression.length > MAX_EXPRESSION_LENGTH) throw new Error('A fórmula excede o limite de 200 caracteres.');
  const tokens = expression.match(/[A-Za-z][A-Za-z0-9]*|(?:\d+(?:\.\d*)?|\.\d+)|[()+*/-]/g) ?? [];
  if (!tokens.length || tokens.join('') !== expression.replace(/\s+/g, '')) throw new Error('Use métricas conhecidas e apenas +, -, *, / e parênteses.');
  let cursor = 0;
  const peek = () => tokens[cursor];
  const consume = () => tokens[cursor++];
  const primary = (): number => {
    const token = consume();
    if (token === '+' || token === '-') {
      const value = primary();
      return token === '-' ? -value : value;
    }
    if (token === '(') {
      const value = sum();
      if (consume() !== ')') throw new Error('Parênteses não correspondentes.');
      return value;
    }
    if (token === undefined) throw new Error('A fórmula está incompleta.');
    if (/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(token)) return Number(token);
    if (!allowedMetrics.has(token)) throw new Error(`Métrica desconhecida: ${token}.`);
    const value = values[token as BibliotecaReportMetric];
    if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`Métrica sem valor numérico: ${token}.`);
    return value;
  };
  const product = (): number => {
    let value = primary();
    while (peek() === '*' || peek() === '/') {
      const operator = consume(); const right = primary();
      if (operator === '/' && right === 0) throw new Error('Divisão por zero.');
      value = operator === '*' ? value * right : value / right;
    }
    return value;
  };
  const sum = (): number => {
    let value = product();
    while (peek() === '+' || peek() === '-') {
      const operator = consume(); const right = product();
      value = operator === '+' ? value + right : value - right;
    }
    return value;
  };
  const result = sum();
  if (cursor !== tokens.length || !Number.isFinite(result)) throw new Error('A fórmula não pôde ser calculada.');
  return Math.round((result + Number.EPSILON) * 100) / 100;
}

export function calculateBibliotecaReportFormulas(formulas: BibliotecaReportFormula[], values: Partial<Record<BibliotecaReportMetric, number>>): BibliotecaReportFormulaResult[] {
  return normalizeBibliotecaReportFormulas(formulas).map((formula) => {
    try {
      return { ...formula, valor: evaluateBibliotecaReportFormula(formula.expressao, values) };
    } catch (error) {
      return { ...formula, valor: null, erro: error instanceof Error ? error.message : 'Fórmula inválida.' };
    }
  });
}
