import { describe, expect, it } from "vitest";
import { XMLParser, XMLValidator } from "fast-xml-parser";
import { serializeBibliotecaMarcBinary, serializeBibliotecaMarcXml } from "@/lib/biblioteca/marcxml-export";
import { parseIso2709File } from "@/lib/biblioteca/sru-catalog";

describe("exportação bibliográfica MARCXML", () => {
  it("gera coleção XML válida com autoridades, assuntos e escape de conteúdo", () => {
    const xml = serializeBibliotecaMarcXml([{
      id: "book-1",
      titulo: "A & <obra>",
      autor: "Autor principal",
      editora: "Editora \"GEEF\"",
      isbn: "9780000000000",
      edicao: "2ª edição",
      ano_publicacao: 2026,
      local_publicacao: "Santa Maria",
      descricao_fisica: "240 páginas",
      classificacao: "133.9",
      numero_chamada: "K18 e.2",
      serie: "Coleção QA",
      autores: [
        { nome: "Autor principal", papel: "autor", ordem: 1 },
        { nome: "Pessoa tradutora", papel: "tradutor", ordem: 2 },
      ],
      assuntos: ["Espiritismo & história", "Espiritismo & história"],
    }]);
    const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@_", removeNSPrefix: true, isArray: (name) => ["record", "datafield", "subfield", "controlfield"].includes(name) });
    const parsed = parser.parse(xml);
    const record = parsed.collection.record[0];
    const fields = record.datafield as Array<{ "@_tag": string; subfield: Array<{ "@_code": string; "#text": string }> }>;

    expect(XMLValidator.validate(xml)).toBe(true);
    expect(record.leader).toBe("00000nam a2200000 i 4500");
    expect(xml).toContain("A &amp; &lt;obra&gt;");
    expect(fields.find((field) => field["@_tag"] === "100")?.subfield[0]["#text"]).toBe("Autor principal");
    expect(fields.find((field) => field["@_tag"] === "700")?.subfield[1]["#text"]).toBe("translator");
    expect(fields.filter((field) => field["@_tag"] === "650")).toHaveLength(1);
    expect(fields.find((field) => field["@_tag"] === "084")?.subfield[1]["#text"]).toBe("GEEF");
  });

  it("serializa arquivo ISO 2709 UTF-8 com comprimentos em bytes e os mesmos dados bibliográficos", () => {
    const bytes = serializeBibliotecaMarcBinary([{
      id: "book-ção",
      titulo: "Ação & memória",
      autor: "Autora GEEF",
      editora: "Edição GEEF",
      isbn: "9780000000000",
      edicao: "1ª edição",
      ano_publicacao: 2026,
      local_publicacao: "Recife",
      descricao_fisica: "120 páginas",
      classificacao: "133.9",
      numero_chamada: "K18",
      autores: [
        { nome: "Autora GEEF", papel: "autor", ordem: 1 },
        { nome: "Pessoa tradutora", papel: "tradutor", ordem: 2 },
      ],
      assuntos: ["Espiritismo & história"],
    }]);
    const parsed = parseIso2709File(bytes);
    const binaryText = new TextDecoder().decode(bytes);

    expect(Number(new TextDecoder().decode(bytes.subarray(0, 5)))).toBe(bytes.length);
    expect(parsed.records[0]).toMatchObject({ title: "Ação & memória", author: "Autora GEEF", publisher: "Edição GEEF", place: "Recife", year: "2026" });
    expect(binaryText).toContain("Espiritismo & história");
    expect(binaryText).toContain("translator");
  });
});
