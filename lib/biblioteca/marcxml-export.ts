export type MarcXmlExportAuthor = { nome: string; papel?: string; ordem?: number };
export type MarcXmlExportBook = {
  id: string;
  titulo: string;
  autor?: string | null;
  editora?: string | null;
  isbn?: string | null;
  edicao?: string | null;
  ano_publicacao?: number | null;
  local_publicacao?: string | null;
  descricao_fisica?: string | null;
  classificacao?: string | null;
  numero_chamada?: string | null;
  serie?: string | null;
  autores?: MarcXmlExportAuthor[];
  assuntos?: string[];
};

const MARC_NS = "http://www.loc.gov/MARC21/slim";

function xmlText(value: unknown) {
  return String(value ?? "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function controlField(tag: string, value: unknown) {
  const text = String(value ?? "").trim();
  return text ? `<controlfield tag="${tag}">${xmlText(text)}</controlfield>` : "";
}

function dataField(tag: string, values: Array<[string, unknown]>, ind1 = " ", ind2 = " ") {
  const parts = values
    .map(([code, value]) => String(value ?? "").trim() ? `<subfield code="${code}">${xmlText(value)}</subfield>` : "")
    .filter(Boolean);
  return parts.length ? `<datafield tag="${tag}" ind1="${ind1}" ind2="${ind2}">${parts.join("")}</datafield>` : "";
}

function mapBook(book: MarcXmlExportBook) {
  const fields: string[] = [
    "<leader>00000nam a2200000 i 4500</leader>",
    controlField("001", book.id),
    controlField("003", "GEEF"),
  ];
  if (book.isbn) fields.push(dataField("020", [["a", book.isbn]]));

  const authors = [...(book.autores ?? [])].filter((author) => author.nome?.trim()).sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0));
  if (!authors.length && book.autor?.trim()) authors.push({ nome: book.autor, papel: "autor" });
  const mainAuthorIndex = authors.findIndex((author) => (author.papel ?? "autor") === "autor");
  const roleTerms: Record<string, string> = {
    organizador: "editor",
    tradutor: "translator",
    ilustrador: "illustrator",
    editor: "editor",
  };
  authors.forEach((author, index) => {
    const isMain = index === mainAuthorIndex;
    const relator = roleTerms[author.papel ?? ""];
    fields.push(dataField(isMain ? "100" : "700", [["a", author.nome], ...(!isMain && relator ? [["e", relator] as [string, unknown]] : [])], isMain ? "1" : " ", " "));
  });

  fields.push(dataField("245", [["a", book.titulo]], mainAuthorIndex >= 0 ? "1" : "0", "0"));
  fields.push(dataField("250", [["a", book.edicao]]));
  fields.push(dataField("264", [["a", book.local_publicacao], ["b", book.editora], ["c", book.ano_publicacao]], " ", "1"));
  fields.push(dataField("300", [["a", book.descricao_fisica]]));
  fields.push(dataField("490", [["a", book.serie]]));
  fields.push(dataField("084", [["a", book.classificacao], ["2", "GEEF"]]));
  fields.push(dataField("090", [["a", book.numero_chamada]]));
  for (const subject of [...new Set(book.assuntos ?? [])]) fields.push(dataField("650", [["a", subject]], " ", "4"));

  return `<record>${fields.filter(Boolean).join("")}</record>`;
}

export function serializeBibliotecaMarcXml(books: MarcXmlExportBook[]) {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<collection xmlns="${MARC_NS}">${books.map(mapBook).join("")}</collection>`;
}
