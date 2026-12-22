import { beforeEach, describe, expect, it, vi } from "vitest";

const { requireModuleAccess } = vi.hoisted(() => ({ requireModuleAccess: vi.fn() }));
vi.mock("@/lib/auth/permissions", () => ({ requireModuleAccess }));

import { POST } from "@/app/api/admin/biblioteca/catalogo/marcxml/route";

const xml = `<collection xmlns="http://www.loc.gov/MARC21/slim"><record>
  <controlfield tag="001">qa-1</controlfield>
  <datafield tag="245"><subfield code="a">Obra MARCXML QA</subfield></datafield>
  <datafield tag="100"><subfield code="a">Autoria QA</subfield></datafield>
</record></collection>`;

function upload(file: File) {
  const form = new FormData();
  form.set("arquivo", file);
  return new Request("http://localhost/api/admin/biblioteca/catalogo/marcxml", { method: "POST", body: form });
}

describe("rota de leitura de arquivo MARCXML", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireModuleAccess.mockResolvedValue(undefined);
  });

  it("nega acesso sem permissão de bibliotecário", async () => {
    requireModuleAccess.mockRejectedValue(new Error("Access denied: pode_biblioteca required"));
    const response = await POST(upload(new File([xml], "catalog.xml", { type: "application/xml" })));
    expect(response.status).toBe(403);
  });

  it("lê registros sem gravar nem armazenar o arquivo", async () => {
    const response = await POST(upload(new File([xml], "catalog.xml", { type: "application/xml" })));
    const result = await response.json();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(result.records[0]).toMatchObject({ id: "qa-1", title: "Obra MARCXML QA", author: "Autoria QA" });
  });

  it("recusa arquivo acima do limite e XML malformado", async () => {
    const large = await POST(upload(new File(["x".repeat(1_000_001)], "large.xml")));
    const malformed = await POST(upload(new File(["<collection>"], "broken.xml")));
    expect(large.status).toBe(400);
    expect(malformed.status).toBe(400);
  });
});
