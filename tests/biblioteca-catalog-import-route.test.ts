import { beforeEach, describe, expect, it, vi } from "vitest";

const { requireModuleAccess, createClient, createServiceRoleClient, revalidatePath } = vi.hoisted(() => ({
  requireModuleAccess: vi.fn(),
  createClient: vi.fn(),
  createServiceRoleClient: vi.fn(),
  revalidatePath: vi.fn(),
}));
vi.mock("@/lib/auth/permissions", () => ({ requireModuleAccess }));
vi.mock("@/lib/supabase/server", () => ({ createClient }));
vi.mock("@/lib/supabase/service-role", () => ({ createServiceRoleClient }));
vi.mock("next/cache", () => ({ revalidatePath }));

import { POST } from "@/app/api/admin/biblioteca/catalogo/importar-marc/route";

const xml = `<collection xmlns="http://www.loc.gov/MARC21/slim"><record>
  <controlfield tag="001">qa-1</controlfield>
  <datafield tag="020"><subfield code="a">978-0-631-14190-7</subfield></datafield>
  <datafield tag="245"><subfield code="a">Obra MARCXML QA</subfield></datafield>
  <datafield tag="100"><subfield code="a">Autoria QA</subfield></datafield>
</record></collection>`;

function upload(file: File, action = "prever", confirmed = false) {
  const form = new FormData();
  form.set("arquivo", file);
  form.set("acao", action);
  if (confirmed) form.set("confirmacao", "sim");
  return new Request("http://localhost/api/admin/biblioteca/catalogo/importar-marc", { method: "POST", body: form });
}

function emptyCatalog() {
  const query = { select: vi.fn(() => query), in: vi.fn(async () => ({ data: [], error: null })) };
  return { from: vi.fn(() => query) };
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

describe("rota de importação de arquivo bibliográfico MARC", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireModuleAccess.mockResolvedValue(undefined);
    createServiceRoleClient.mockReturnValue(emptyCatalog());
    createClient.mockReturnValue({ rpc: vi.fn().mockResolvedValue({ data: { created: 1, skipped_existing: 0, subjects_linked: 2 }, error: null }) });
  });

  it("nega prévia sem permissão de consulta", async () => {
    requireModuleAccess.mockRejectedValue(new Error("Access denied: pode_biblioteca_consultar required"));
    const response = await POST(upload(new File([xml], "catalog.xml", { type: "application/xml" })));
    expect(response.status).toBe(403);
  });

  it("nega uma chamada anônima vazia antes de validar campos do formulário", async () => {
    requireModuleAccess.mockRejectedValue(new Error("Access denied: pode_biblioteca_consultar required"));
    const response = await POST(new Request("http://localhost/api/admin/biblioteca/catalogo/importar-marc", { method: "POST" }));
    expect(response.status).toBe(403);
  });

  it("lê todos os registros da prévia e contabiliza novas obras", async () => {
    const response = await POST(upload(new File([xml], "catalog.xml", { type: "application/xml" })));
    const result = await response.json();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(result).toMatchObject({ format: "marcxml", total: 1, novos: 1, existentes: 0 });
    expect(result.records[0]).toMatchObject({ id: "qa-1", title: "Obra MARCXML QA", author: "Autoria QA", exists: false });
    expect(requireModuleAccess).toHaveBeenCalledWith("pode_biblioteca_consultar", ["bibliotecario"]);
  });

  it("marca como existente somente uma entrada de catálogo ligada a uma obra", async () => {
    createServiceRoleClient.mockReturnValue({
      from: vi.fn((table: string) => ({
        select: vi.fn(() => ({
          in: vi.fn(async () => table === "catalogo_livros"
            ? { data: [{ id: "book-1", chave_catalogo: "isbn:9780631141907" }], error: null }
            : { data: [{ livro_id: "book-1" }], error: null }),
        })),
      })),
    });
    const response = await POST(upload(new File([xml], "catalog.xml", { type: "application/xml" })));
    const result = await response.json();
    expect(result).toMatchObject({ novos: 0, existentes: 1, records: [{ exists: true }] });
  });

  it("lê MARC21 ISO 2709 binário e indica o formato detectado", async () => {
    const response = await POST(upload(iso2709File()));
    const result = await response.json();
    expect(response.status).toBe(200);
    expect(result.format).toBe("iso2709");
    expect(result.records[0]).toMatchObject({ id: "qa-mrc-1", title: "Obra MARC21 ISO QA" });
  });

  it("exige permissão de operação e confirmação explícita antes da gravação", async () => {
    const denied = await POST(upload(new File([xml], "catalog.xml"), "importar"));
    expect(denied.status).toBe(400);
    requireModuleAccess.mockImplementation(async (permission: string) => {
      if (permission === "pode_biblioteca_operar") throw new Error("Access denied: pode_biblioteca_operar required");
    });
    const noPermission = await POST(upload(new File([xml], "catalog.xml"), "importar", true));
    expect(noPermission.status).toBe(403);
  });

  it("grava pela RPC autenticada e invalida o catálogo após sucesso", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: { created: 1, skipped_existing: 0, subjects_linked: 2 }, error: null });
    createClient.mockResolvedValue({ rpc });
    const response = await POST(upload(new File([xml], "catalog.xml"), "importar", true));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ result: { created: 1, skipped: 0, subjectsLinked: 2 } });
    expect(rpc).toHaveBeenCalledWith("library_import_catalog_marc", { p_items: [expect.objectContaining({ titulo: "Obra MARCXML QA", autor: "Autoria QA", ano_publicacao: null, assuntos: [] })] });
    expect(revalidatePath).toHaveBeenCalledWith("/admin/biblioteca");
  });

  it("recusa arquivo acima do limite, XML malformado e duplicata interna", async () => {
    const duplicateXml = `<collection>${xml.match(/<record>[\s\S]*?<\/record>/)?.[0]}${xml.match(/<record>[\s\S]*?<\/record>/)?.[0]}</collection>`;
    const large = await POST(upload(new File(["x".repeat(1_000_001)], "large.xml")));
    const malformed = await POST(upload(new File(["<collection>"], "broken.xml")));
    const duplicate = await POST(upload(new File([duplicateXml], "duplicate.xml")));
    expect(large.status).toBe(400);
    expect(malformed.status).toBe(400);
    expect((await duplicate.json()).error).toContain("Obras repetidas");
  });
});
