import { describe, expect, it } from "vitest";
import { XMLParser, XMLValidator } from "fast-xml-parser";
import { serializeBibliotecaMarcXml } from "@/lib/biblioteca/marcxml-export";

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
});
