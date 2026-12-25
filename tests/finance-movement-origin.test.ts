import { describe, expect, it } from "vitest";
import {
  financeOriginFilters,
  getFinanceMovementOriginLabel,
  isFinanceOriginFilter,
} from "@/lib/financeiro/origem-movimento";

describe("origem dos lançamentos financeiros", () => {
  it("oferece filtros separados para lançamentos manuais e cada módulo", () => {
    expect(financeOriginFilters.map(({ value }) => value)).toEqual([
      "todos",
      "manual",
      "biblioteca",
      "livraria",
    ]);
    expect(isFinanceOriginFilter("biblioteca")).toBe(true);
    expect(isFinanceOriginFilter("livraria")).toBe(true);
    expect(isFinanceOriginFilter("eventos")).toBe(false);
    expect(isFinanceOriginFilter("tarefeiros")).toBe(false);
    expect(isFinanceOriginFilter("institucional")).toBe(false);
    expect(isFinanceOriginFilter("manual")).toBe(true);
    expect(isFinanceOriginFilter("outro")).toBe(false);
  });

  it("apresenta nomes específicos para integrações conhecidas", () => {
    expect(getFinanceMovementOriginLabel("livraria", "movimento_livraria", "movement-id"))
      .toBe("Venda da Livraria");
    expect(getFinanceMovementOriginLabel("biblioteca", "pagamento_multa_biblioteca", "payment-id"))
      .toBe("Pagamento de multa da Biblioteca");
    expect(getFinanceMovementOriginLabel("tarefeiros", "repasse", "repasse-id"))
      .toBe("Tarefeiros");
    expect(getFinanceMovementOriginLabel("eventos", "despesa_evento", "event-expense-id"))
      .toBe("Eventos");
    expect(getFinanceMovementOriginLabel(null, null, null)).toBe("Financeiro manual");
    expect(getFinanceMovementOriginLabel("toString", "unknown", "source-id"))
      .toBe("Origem integrada");
  });
});
