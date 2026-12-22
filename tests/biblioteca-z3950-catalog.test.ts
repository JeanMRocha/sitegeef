import { describe, expect, it, vi } from "vitest";
import { serializeBibliotecaMarcBinary } from "@/lib/biblioteca/marcxml-export";
import { buildZ3950Commands, searchZ3950Catalog, Z3950_TARGET } from "@/lib/biblioteca/z3950-catalog";

describe("consulta Z39.50 do catálogo remoto", () => {
  it("usa o alvo LCDB fixo e restringe consultas por título e ISBN", () => {
    expect(Z3950_TARGET).toBe("lx2.loc.gov:210/LCDB");
    expect(buildZ3950Commands("Ação & memória")).toContain('find @attr 1=4 "Ação & memória"');
    expect(buildZ3950Commands("978-0-306-40615-7")).toContain('find @attr 1=7 "9780306406157"');
    expect(buildZ3950Commands("Ação")).toContain("show 1+10");
  });

  it("recusa comandos ou caracteres de controle no termo", () => {
    expect(() => buildZ3950Commands('livro"\nquit')).toThrow(/aspas nem controles/);
    expect(() => buildZ3950Commands("x\u0000" )).toThrow(/aspas nem controles/);
    expect(() => buildZ3950Commands("x")).toThrow(/entre 2 e 100/);
  });

  it("converte registros ISO 2709 recebidos em resultados revisáveis", async () => {
    const output = serializeBibliotecaMarcBinary([{
      id: "loc-1",
      titulo: "Ação & memória",
      autor: "Autora GEEF",
      editora: "Editora GEEF",
      isbn: "9780000000000",
      autores: [],
      assuntos: [],
    }]);
    const client = vi.fn().mockResolvedValue({ output, stdout: "Number of hits: 14, setno 1" });

    const result = await searchZ3950Catalog("Ação & memória", client);

    expect(client).toHaveBeenCalledWith("Ação & memória");
    expect(result).toMatchObject({ total: 14, records: [{ title: "Ação & memória", author: "Autora GEEF", isbn: "9780000000000" }] });
  });

  it("mantém resultado vazio quando o servidor informa zero ocorrências", async () => {
    const client = vi.fn().mockResolvedValue({ output: new Uint8Array(), stdout: "Number of hits: 0, setno 1" });
    await expect(searchZ3950Catalog("obra inexistente", client)).resolves.toEqual({ total: 0, records: [] });
  });
});
