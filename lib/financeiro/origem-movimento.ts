export const financeOriginModules = [
  { value: "biblioteca", label: "Biblioteca" },
  { value: "livraria", label: "Livraria" },
] as const;

export type FinanceOriginModule = (typeof financeOriginModules)[number]["value"];
export type FinanceOriginFilter = "todos" | "manual" | FinanceOriginModule;

export const financeOriginFilters: { value: FinanceOriginFilter; label: string }[] = [
  { value: "todos", label: "Todas as origens" },
  { value: "manual", label: "Financeiro manual" },
  ...financeOriginModules,
];

const moduleLabels: Record<string, string> = {
  biblioteca: "Biblioteca",
  livraria: "Livraria",
  eventos: "Eventos",
  tarefeiros: "Tarefeiros",
  institucional: "Institucional",
};

const typeLabels: Record<string, string> = {
  movimento_livraria: "Venda da Livraria",
  multa_biblioteca: "Multa da Biblioteca",
  pagamento_multa_biblioteca: "Pagamento de multa da Biblioteca",
  pagamento_aquisicao_biblioteca: "Pagamento de aquisição da Biblioteca",
};

export function isFinanceOriginFilter(value: string): value is FinanceOriginFilter {
  return value === "todos"
    || value === "manual"
    || financeOriginModules.some((module) => module.value === value);
}

export function getFinanceMovementOriginLabel(
  module: string | null | undefined,
  type: string | null | undefined,
  originId?: string | null,
): string {
  if (!originId) return "Financeiro manual";
  if (type && typeLabels[type]) return typeLabels[type];
  if (module && Object.hasOwn(moduleLabels, module)) return moduleLabels[module];
  return "Origem integrada";
}
