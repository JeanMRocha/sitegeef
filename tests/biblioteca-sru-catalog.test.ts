import { describe, expect, it, vi } from "vitest";
import { buildSruUrl, parseBibliographicImportFile, parseIso2709File, parseMarcXmlFile, parseSruResponse, searchRemoteCatalog } from "@/lib/biblioteca/sru-catalog";

const marcRecord = (id: string, title = "The divine comedy;") => `
  <record xmlns="http://www.loc.gov/MARC21/slim">
    <controlfield tag="001">${id}</controlfield>
    <datafield tag="020"><subfield code="a">978-0-631-14190-7</subfield></datafield>
    <datafield tag="100"><subfield code="a">Dante Alighieri,</subfield><subfield code="d">1265-1321.</subfield></datafield>
    <datafield tag="245"><subfield code="a">${title}</subfield><subfield code="b">a poem.</subfield></datafield>
    <datafield tag="250"><subfield code="a">Second edition /</subfield></datafield>
    <datafield tag="264"><subfield code="a">Oxford,</subfield><subfield code="b">Example Press,</subfield><subfield code="c">1972 [c1965]</subfield></datafield>
    <datafield tag="300"><subfield code="a">805 pages</subfield><subfield code="c">18 cm</subfield></datafield>
    <datafield tag="050"><subfield code="a">PQ4302</subfield><subfield code="b">.F72c</subfield></datafield>
    <datafield tag="082"><subfield code="a">851/.1</subfield></datafield>
  </record>`;

function responseXml(records = [marcRecord("123456")], total = records.length) {
  return `<?xml version="1.0"?><zs:searchRetrieveResponse xmlns:zs="http://www.loc.gov/zing/srw/">
    <zs:numberOfRecords>${total}</zs:numberOfRecords><zs:records>
      ${records.map((record, index) => `<zs:record><zs:recordData>${record}</zs:recordData><zs:recordPosition>${index + 1}</zs:recordPosition></zs:record>`).join("")}
    </zs:records></zs:searchRetrieveResponse>`;
}

function iso2709Record(titleBytes: Uint8Array, encoding: "a" | " ") {
  const encoder = new TextEncoder();
  const values = [
    { tag: "001", content: encoder.encode("GEEF-ISO-01") },
    { tag: "100", content: encoder.encode("  \x1FaAutor de QA") },
    { tag: "245", content: Uint8Array.from([...encoder.encode("10\x1Fa"), ...titleBytes]) },
    { tag: "264", content: encoder.encode(" 1\x1FaRecife\x1FbEditora QA\x1Fc2026") },
  ];
  const directory = values.map((field, index) => {
    const start = values.slice(0, index).reduce((sum, previous) => sum + previous.content.length + 1, 0);
    return `${field.tag}${String(field.content.length + 1).padStart(4, "0")}${String(start).padStart(5, "0")}`;
  }).join("");
  const directoryBytes = encoder.encode(`${directory}\x1e`);
  const baseAddress = 24 + directoryBytes.length;
  const fieldBytes = values.flatMap((field) => [...field.content, 0x1e]);
  const recordLength = baseAddress + fieldBytes.length + 1;
  const leader = [..."00000nam a2200000 i 4500"];
  for (let index = 0; index < 5; index += 1) leader[index] = String(Math.floor(recordLength / (10 ** (4 - index))) % 10);
  leader[9] = encoding;
  for (let index = 0; index < 5; index += 1) leader[12 + index] = String(Math.floor(baseAddress / (10 ** (4 - index))) % 10);
  return Uint8Array.from([...encoder.encode(leader.join("")), ...directoryBytes, ...fieldBytes, 0x1d]);
}

describe("catálogo remoto SRU/MARCXML", () => {
  it("consulta somente o endpoint fixo e monta CQL escapado para título ou ISBN", () => {
    const titleUrl = buildSruUrl('Dante "Comédia"');
    expect(titleUrl.origin + titleUrl.pathname).toBe("https://lx2.loc.gov/sru/lcdb");
    expect(titleUrl.searchParams.get("query")).toBe('dc.title="Dante \\\"Comédia\\\""');
    expect(titleUrl.searchParams.get("maximumRecords")).toBe("10");
    expect(titleUrl.searchParams.get("recordSchema")).toBe("marcxml");

    const isbnUrl = buildSruUrl("978-0-631-14190-7");
    expect(isbnUrl.searchParams.get("query")).toBe('bath.isbn="9780631141907"');
    expect(() => buildSruUrl("x" )).toThrow("entre 2 e 100");
    expect(() => buildSruUrl("a".repeat(101))).toThrow("entre 2 e 100");
  });

  it("converte os campos MARC úteis e limita o resultado a dez obras", () => {
    const records = Array.from({ length: 12 }, (_, index) => marcRecord(String(index + 1)));
    const parsed = parseSruResponse(responseXml(records, 25));

    expect(parsed.total).toBe(25);
    expect(parsed.records).toHaveLength(10);
    expect(parsed.records[0]).toMatchObject({
      id: "1",
      title: "The divine comedy; a poem.",
      author: "Dante Alighieri, 1265-1321.",
      publisher: "Example Press",
      isbn: "978-0-631-14190-7",
      edition: "Second edition",
      year: "1972",
      place: "Oxford",
      physicalDescription: "805 pages; 18 cm",
      classification: "851/.1",
      callNumber: "PQ4302 .F72c",
    });
  });

  it("recusa XML inválido, DTD e diagnóstico SRU", () => {
    expect(() => parseSruResponse("<broken>")).toThrow("XML inválida");
    expect(() => parseSruResponse(`<!DOCTYPE x [<!ENTITY bomb "x">]>${responseXml([])}`)).toThrow("XML inválida");
    expect(() => parseSruResponse('<zs:searchRetrieveResponse xmlns:zs="urn:sru"><zs:diagnostics><zs:diagnostic><zs:message>Erro</zs:message></zs:diagnostic></zs:diagnostics></zs:searchRetrieveResponse>'))
      .toThrow("não conseguiu concluir");
  });

  it("lê coleções MARCXML locais, com limite de dez registros", () => {
    const file = `<collection xmlns="http://www.loc.gov/MARC21/slim">${Array.from({ length: 12 }, (_, index) => marcRecord(String(index + 1))).join("")}</collection>`;
    const parsed = parseMarcXmlFile(file);
    expect(parsed.total).toBe(12);
    expect(parsed.records).toHaveLength(10);
    expect(parsed.records[0].title).toBe("The divine comedy; a poem.");
    expect(() => parseMarcXmlFile("<collection/>" )).toThrow("não contém registros");
  });

  it("permite elevar explicitamente o limite de registros de uma importação em lote", () => {
    const file = `<collection xmlns="http://www.loc.gov/MARC21/slim">${Array.from({ length: 24 }, (_, index) => marcRecord(String(index + 1))).join("")}</collection>`;
    const parsed = parseMarcXmlFile(file, 25);
    expect(parsed.total).toBe(24);
    expect(parsed.records).toHaveLength(24);
  });

  it("preserva créditos autorais adicionais e assuntos MARC na prévia", () => {
    const xml = `<collection xmlns="http://www.loc.gov/MARC21/slim">${marcRecord("multi-author")
      .replace("</record>", `<datafield tag="700"><subfield code="a">Mary Translator</subfield><subfield code="e">translator</subfield></datafield><datafield tag="650"><subfield code="a">Literatura espírita</subfield></datafield><datafield tag="651"><subfield code="a">Brasil</subfield></datafield></record>`)}</collection>`;
    const parsed = parseMarcXmlFile(xml);
    expect(parsed.records[0]).toMatchObject({
      author: "Dante Alighieri, 1265-1321.",
      authors: [
        { name: "Dante Alighieri, 1265-1321.", role: "autor" },
        { name: "Mary Translator", role: "tradutor" },
      ],
      subjects: ["Literatura espírita", "Brasil"],
    });
  });

  it("faz requisição com timeout e sem seguir redirecionamentos", async () => {
    const fetcher = vi.fn<typeof fetch>(async () => new Response(responseXml(), {
      status: 200,
      headers: { "content-type": "text/xml; charset=utf-8" },
    }));

    const result = await searchRemoteCatalog("Dante", fetcher);

    expect(result.records).toHaveLength(1);
    expect(fetcher).toHaveBeenCalledOnce();
    const [input, init] = fetcher.mock.calls[0];
    expect(String(input)).toContain("https://lx2.loc.gov/sru/lcdb?");
    expect(init?.redirect).toBe("manual");
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("importa ISO 2709 UTF-8 com campos em ordem de diretório e seleciona a prévia", () => {
    const bytes = iso2709Record(new TextEncoder().encode("Ação bibliográfica"), "a");
    const result = parseIso2709File(bytes);

    expect(result).toMatchObject({
      total: 1,
      records: [{ title: "Ação bibliográfica", author: "Autor de QA", publisher: "Editora QA", place: "Recife", year: "2026" }],
    });
    expect(parseBibliographicImportFile(bytes).format).toBe("iso2709");
  });

  it("decodifica MARC-8 pelo líder e rejeita registros truncados e campos malformados", () => {
    const marc8Title = Uint8Array.from([...new TextEncoder().encode("Caf"), 0xe2, 0x65]);
    expect(parseIso2709File(iso2709Record(marc8Title, " ")).records[0].title).toBe("Café");

    const bytes = iso2709Record(new TextEncoder().encode("Título"), "a");
    expect(() => parseIso2709File(bytes.subarray(0, bytes.length - 1))).toThrow("tamanho de registro inválido");
    const broken = bytes.slice();
    broken[24] = 0x78;
    expect(() => parseIso2709File(broken)).toThrow("Campo inválido no diretório ISO 2709");
  });
});
