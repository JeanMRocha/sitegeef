import { describe, expect, it } from "vitest";
import { marcCatalogKey, toCatalogImportItems, validateMarcImportRecords } from "@/lib/biblioteca/marc-import";
import type { RemoteCatalogRecord } from "@/lib/biblioteca/sru-catalog";

const base: RemoteCatalogRecord = {
  id: "qa-1",
  title: "Título bibliográfico",
  author: "Autoria QA",
  publisher: "Editora QA",
  isbn: "978-0-631-14190-7",
  edition: "2. edição",
  year: "2026",
  place: "Recife",
  physicalDescription: "200 páginas",
  classification: "851/.1",
  callNumber: "PQ4302 .F72c",
};

describe("importação em lote de registros MARC", () => {
  it("normaliza a identidade pelo ISBN e preserva título/autoria como fallback", () => {
    expect(marcCatalogKey(base)).toBe("isbn:9780631141907");
    expect(marcCatalogKey({ ...base, isbn: "" })).toBe("title:título bibliográfico|autoria qa");
  });

  it("bloqueia duplicatas dentro do arquivo antes de chamar a gravação transacional", () => {
    expect(() => validateMarcImportRecords([base, { ...base, id: "qa-2" }])).toThrow("Obras repetidas no arquivo MARC");
    expect(validateMarcImportRecords([base])).toEqual([base]);
    expect(() => validateMarcImportRecords(Array.from({ length: 501 }, (_, index) => ({ ...base, id: `qa-${index}`, title: `Título ${index}` })))).toThrow("de 1 a 500");
  });

  it("mapeia metadados MARC para o contrato da RPC e mantém ano numérico", () => {
    expect(toCatalogImportItems([base])[0]).toEqual({
      titulo: base.title,
      autor: base.author,
      autores: [{ nome: base.author, papel: "autor", ordem: 1 }],
      assuntos: [],
      editora: base.publisher,
      isbn: base.isbn,
      categoria: "",
      sinopse: "",
      publico: "Geral",
      edicao: base.edition,
      ano_publicacao: 2026,
      descricao_fisica: base.physicalDescription,
      local_publicacao: base.place,
      classificacao: base.classification,
      numero_chamada: base.callNumber,
    });
  });

  it("mantém papéis de autores adicionais e escolhe o primeiro assunto como categoria principal", () => {
    const record = {
      ...base,
      authors: [
        { name: "Autoria QA", role: "autor" as const },
        { name: "Tradutora QA", role: "tradutor" as const },
        { name: "Editora QA", role: "editor" as const },
      ],
      subjects: ["Literatura espírita", "Brasil"],
    };
    expect(toCatalogImportItems([record])[0]).toMatchObject({
      categoria: "Literatura espírita",
      assuntos: ["Literatura espírita", "Brasil"],
      autores: [
        { nome: "Autoria QA", papel: "autor", ordem: 1 },
        { nome: "Tradutora QA", papel: "tradutor", ordem: 2 },
        { nome: "Editora QA", papel: "editor", ordem: 3 },
      ],
    });
  });
});
