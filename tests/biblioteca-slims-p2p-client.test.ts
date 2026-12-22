import { describe, expect, it } from "vitest";
import {
  buildSlimsP2pSearchUrl,
  isPublicSlimsP2pAddress,
  normalizeSlimsP2pBaseUrl,
  parseSlimsP2pResults,
  searchSlimsP2p,
} from "@/lib/biblioteca/slims-p2p-client";

const response = `<?xml version="1.0" encoding="UTF-8"?>
<modsCollection xmlns="http://www.loc.gov/mods/v3" xmlns:slims="http://slims.web.id">
  <slims:resultInfo><slims:modsResultNum>12</slims:modsResultNum><slims:modsResultPage>1</slims:modsResultPage></slims:resultInfo>
  <mods ID="1234567890"><titleInfo><title>Livro de teste</title></titleInfo>
    <name><namePart>Autora Exemplo</namePart><role><roleTerm>creator</roleTerm></role></name>
    <originInfo><place><placeTerm>Recife</placeTerm></place><publisher>Editora GEEF</publisher><dateIssued>2024</dateIssued><edition>2. ed.</edition></originInfo>
    <identifier type="isbn">9780000000000</identifier><physicalDescription><extent>120 páginas</extent></physicalDescription>
    <classification>133.9</classification><classificationItem>K18</classificationItem>
    <slims:image>capa.jpg</slims:image>
    <slims:digitals><slims:digital_item id="91" path="docs/arquivo.pdf" mimetype="application/pdf" url="https://catalogo.example.org/arquivo">Texto completo</slims:digital_item></slims:digitals>
  </mods>
</modsCollection>`;

describe("cliente SLiMS P2P", () => {
  it("normaliza uma fonte HTTPS sem aceitar credenciais, porta ou query arbitrária", () => {
    expect(normalizeSlimsP2pBaseUrl("https://catalogo.example.org/slims/")).toBe("https://catalogo.example.org/slims");
    expect(() => normalizeSlimsP2pBaseUrl("http://catalogo.example.org")).toThrow(/HTTPS/);
    expect(() => normalizeSlimsP2pBaseUrl("https://user:pass@catalogo.example.org")).toThrow(/HTTPS/);
    expect(() => normalizeSlimsP2pBaseUrl("https://catalogo.example.org:8443")).toThrow(/HTTPS/);
    expect(() => normalizeSlimsP2pBaseUrl("https://catalogo.example.org/?next=http://127.0.0.1")).toThrow(/HTTPS/);
  });

  it("constrói a consulta no endpoint SLiMS sem permitir mudar o host", () => {
    const url = buildSlimsP2pSearchUrl("https://catalogo.example.org/slims", "Ação & memória", "title");
    expect(url.origin).toBe("https://catalogo.example.org");
    expect(url.pathname).toBe("/slims/index.php");
    expect(url.searchParams.get("resultXML")).toBe("true");
    expect(url.searchParams.get("title")).toBe("Ação & memória");
    expect(() => buildSlimsP2pSearchUrl("https://catalogo.example.org", "x")).toThrow(/2 e 100/);
    expect(() => buildSlimsP2pSearchUrl("https://catalogo.example.org", "sem isbn", "isbn")).toThrow(/ISBN/);
  });

  it("recusa intervalos IPv4/IPv6 especiais usados por redes privadas e metadados", () => {
    for (const address of ["127.0.0.1", "10.1.2.3", "172.16.0.2", "192.168.1.2", "169.254.169.254", "100.64.0.1", "::1", "fc00::1", "fe80::1", "::ffff:127.0.0.1"]) {
      expect(isPublicSlimsP2pAddress(address), address).toBe(false);
    }
    expect(isPublicSlimsP2pAddress("8.8.8.8")).toBe(true);
    expect(isPublicSlimsP2pAddress("2606:4700:4700::1111")).toBe(true);
    expect(isPublicSlimsP2pAddress("not-an-ip")).toBe(false);
  });

  it("bloqueia destinos privados antes de abrir uma conexão HTTPS", async () => {
    await expect(searchSlimsP2p("https://127.0.0.1", "consulta local")).rejects.toThrow(/não público/);
    await expect(searchSlimsP2p("https://169.254.169.254", "metadata")).rejects.toThrow(/não público/);
  });

  it("mapeia MODS SLiMS e limita o resultado às dez primeiras obras", () => {
    const parsed = parseSlimsP2pResults(response);
    expect(parsed).toEqual({
      total: 12,
      records: [{
        id: "1234567890", title: "Livro de teste", author: "Autora Exemplo", publisher: "Editora GEEF",
        isbn: "9780000000000", edition: "2. ed.", year: "2024", place: "Recife",
        physicalDescription: "120 páginas", classification: "133.9", callNumber: "K18",
        coverAvailable: true,
        digitalFiles: [{ title: "Texto completo", mimeType: "application/pdf" }],
      }],
    });
    expect(() => parseSlimsP2pResults(response.replace("<modsCollection", "<!DOCTYPE x><modsCollection"))).toThrow(/XML inválido/);
    expect(() => parseSlimsP2pResults("x".repeat(1_000_001))).toThrow(/XML inválido/);
    const oneRecord = response.match(/  <mods ID="1234567890">[\s\S]*?  <\/mods>/)?.[0];
    expect(oneRecord).toBeTruthy();
    const twelveRecords = response.replace(oneRecord!, Array.from({ length: 12 }, (_, index) => oneRecord!.replace('ID="1234567890"', `ID="${index + 1}"`)).join("\n"));
    expect(parseSlimsP2pResults(twelveRecords)).toMatchObject({ total: 12, records: expect.any(Array) });
    expect(parseSlimsP2pResults(twelveRecords).records).toHaveLength(10);
  });
});
