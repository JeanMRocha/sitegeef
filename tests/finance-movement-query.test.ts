import { beforeEach, describe, expect, it, vi } from "vitest";

const { requireModuleAccess, createClient } = vi.hoisted(() => ({
  requireModuleAccess: vi.fn(),
  createClient: vi.fn(),
}));

vi.mock("@/lib/auth/permissions", () => ({ requireModuleAccess }));
vi.mock("@/lib/supabase/server", () => ({ createClient }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/areas/invalidate-user-area", () => ({ invalidateUserAreaCache: vi.fn() }));

import {
  deleteMovimento,
  getMovimentosFinanceiros,
  updateMovimento,
} from "@/app/admin/financeiro/actions";

describe("consulta filtrada dos lançamentos financeiros", () => {
  const builder: Record<string, any> = {};

  beforeEach(() => {
    vi.clearAllMocks();
    requireModuleAccess.mockResolvedValue(undefined);
    for (const method of ["select", "order", "is", "eq", "update", "delete"]) {
      builder[method] = vi.fn(() => builder);
    }
    builder.maybeSingle = vi.fn(() => Promise.resolve({ data: null, error: null }));
    builder.then = (resolve: (value: unknown) => unknown, reject: (error: unknown) => unknown) =>
      Promise.resolve({ data: [], error: null }).then(resolve, reject);
    createClient.mockResolvedValue({ from: vi.fn(() => builder) });
  });

  it("restringe a origem manual a movimentos sem vínculo", async () => {
    await getMovimentosFinanceiros(undefined, undefined, "manual");
    expect(builder.is).toHaveBeenCalledWith("origem_id", null);
    expect(builder.eq).not.toHaveBeenCalledWith("origem_modulo", expect.anything());
  });

  it("filtra por módulo sem aceitar uma origem arbitrária", async () => {
    await getMovimentosFinanceiros(undefined, undefined, "biblioteca");
    expect(builder.eq).toHaveBeenCalledWith("origem_modulo", "biblioteca");

    vi.clearAllMocks();
    await expect(getMovimentosFinanceiros(undefined, undefined, "outro")).resolves.toEqual([]);
    expect(createClient).not.toHaveBeenCalled();
  });

  it("não atualiza nem exclui lançamentos ligados a um módulo", async () => {
    await expect(updateMovimento("movement-id", { descricao: "Alterada" }))
      .resolves.toEqual({ success: false });
    expect(builder.is).toHaveBeenCalledWith("origem_id", null);

    await expect(deleteMovimento("movement-id")).resolves.toEqual({ success: false });
    expect(builder.is).toHaveBeenCalledWith("origem_id", null);
  });
});
