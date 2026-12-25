import { beforeEach, describe, expect, it, vi } from "vitest";

const { requireModuleAccess, createServiceRoleClient } = vi.hoisted(() => ({
  requireModuleAccess: vi.fn(),
  createServiceRoleClient: vi.fn(),
}));
vi.mock("@/lib/auth/permissions", () => ({ requireModuleAccess }));
vi.mock("@/lib/supabase/service-role", () => ({ createServiceRoleClient }));

import { GET } from "@/app/api/admin/biblioteca/catalogo/exportar-marc/route";

function request(format = "marcxml") {
  return new Request(`http://localhost/api/admin/biblioteca/catalogo/exportar-marc?formato=${format}`);
}

describe("exportação administrativa MARCXML", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireModuleAccess.mockResolvedValue(undefined);
  });

  it("nega acesso sem permissão da Biblioteca", async () => {
    requireModuleAccess.mockRejectedValue(new Error("Access denied: pode_biblioteca_consultar required"));
    const response = await GET(request());
    expect(response.status).toBe(403);
    expect(requireModuleAccess).toHaveBeenCalledWith("pode_biblioteca_consultar", ["bibliotecario"]);
    expect(createServiceRoleClient).not.toHaveBeenCalled();
  });

  it("exporta coleção vazia sem cache e como anexo MARCXML", async () => {
    const eq = vi.fn(() => query);
    const query = {
      select: vi.fn(() => query),
      eq,
      order: vi.fn(() => query),
      range: vi.fn(async () => ({ data: [], error: null })),
      in: vi.fn(async () => ({ data: [], error: null })),
    };
    createServiceRoleClient.mockReturnValue({ from: vi.fn(() => query) });

    const response = await GET(request());
    const xml = await response.text();
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/marcxml+xml");
    expect(response.headers.get("content-disposition")).toContain("biblioteca-geef.marcxml");
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(xml).toContain("<collection");
    expect(xml).toContain("</collection>");
    expect(eq).toHaveBeenCalledWith("ativo", true);
  });

  it("exporta arquivo ISO 2709 vazio como .mrc e sem cache", async () => {
    const query = {
      select: vi.fn(() => query),
      eq: vi.fn(() => query),
      order: vi.fn(() => query),
      range: vi.fn(async () => ({ data: [], error: null })),
      in: vi.fn(async () => ({ data: [], error: null })),
    };
    createServiceRoleClient.mockReturnValue({ from: vi.fn(() => query) });

    const response = await GET(request("iso2709"));
    const binary = new Uint8Array(await response.arrayBuffer());
    expect(response.status).toBe(200);
    expect(binary).toHaveLength(0);
    expect(response.headers.get("content-type")).toContain("application/marc");
    expect(response.headers.get("content-disposition")).toContain("biblioteca-geef.mrc");
    expect(response.headers.get("cache-control")).toContain("no-store");
  });
});
