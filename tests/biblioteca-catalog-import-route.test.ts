import { beforeEach, describe, expect, it, vi } from "vitest";

const { requireModuleAccess } = vi.hoisted(() => ({ requireModuleAccess: vi.fn() }));
vi.mock("@/lib/auth/permissions", () => ({ requireModuleAccess }));

import { POST } from "@/app/api/admin/biblioteca/catalogo/importar-marc/route";

const xml = `<collection xmlns="http://www.loc.gov/MARC21/slim"><record>
  <controlfield tag="001">qa-1</controlfield>
  <datafield tag="245"><subfield code="a">Obra MARCXML QA</subfield></datafield>
  <datafield tag="100"><subfield code="a">Autoria QA</subfield></datafield>
</record></collection>`;

function upload(file: File) {
  const form = new FormData();
  form.set("arquivo", file);
  return new Request("http://localhost/api/admin/biblioteca/catalogo/importar-marc", { method: "POST", body: form });
}

function iso2709File() {
  const encoder = new TextEncoder();
  const fields = [
    { tag: "001", value: encoder.encode("qa-mrc-1") },
    { tag: "245", value: encoder.encode("10\x1FaObra MARC21 ISO QA") },
  ];
  const directory = fields.map((field, index) => {
    const start = fields.slice(0, index).reduce((total, previous) => total + previous.value.length + 1, 0);
    return `${field.tag}${String(field.value.length + 1).padStart(4, "0")}${String(start).padStart(5, "0")}`;
  }).join("");
  const directoryBytes = encoder.encode(`${directory}\x1e`);
  const base = 24 + directoryBytes.length;
  const data = fields.flatMap((field) => [...field.value, 0x1e]);
  const length = base + data.length + 1;
  const leader = [..."00000nam a2200000 i 4500"];
  for (let index = 0; index < 5; index += 1) leader[index] = String(Math.floor(length / (10 ** (4 - index))) % 10);
  for (let index = 0; index < 5; index += 1) leader[12 + index] = String(Math.floor(base / (10 ** (4 - index))) % 10);
  return new File([Uint8Array.from([...encoder.encode(leader.join("")), ...directoryBytes, ...data, 0x1d])], "catalog.mrc");
}

describe("rota de importação de arquivo bibliográfico", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireModuleAccess.mockResolvedValue(undefined);
  });

  it("nega acesso sem permissão de bibliotecário", async () => {
    requireModuleAccess.mockRejectedValue(new Error("Access denied: pode_biblioteca_consultar required"));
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

  it("lê MARC21 ISO 2709 binário e indica o formato detectado", async () => {
    const response = await POST(upload(iso2709File()));
    const result = await response.json();

    expect(response.status).toBe(200);
    expect(result.format).toBe("iso2709");
    expect(result.records[0]).toMatchObject({ id: "qa-mrc-1", title: "Obra MARC21 ISO QA" });
  });

  it("recusa arquivo acima do limite e XML malformado", async () => {
    const large = await POST(upload(new File(["x".repeat(1_000_001)], "large.xml")));
    const malformed = await POST(upload(new File(["<collection>"], "broken.xml")));
    expect(large.status).toBe(400);
    expect(malformed.status).toBe(400);
  });
});
