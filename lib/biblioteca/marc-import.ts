import type { RemoteCatalogRecord } from "@/lib/biblioteca/sru-catalog";

export const BIBLIOTECA_MARC_IMPORT_MAX_RECORDS = 500;

export function marcCatalogKey(record: Pick<RemoteCatalogRecord, "title" | "author" | "isbn">) {
  const isbn = record.isbn.toLowerCase().replace(/[^0-9x]/g, "");
  return isbn ? `isbn:${isbn}` : `title:${record.title.trim().toLowerCase()}|${record.author.trim().toLowerCase()}`;
}

export function validateMarcImportRecords(records: RemoteCatalogRecord[]) {
  if (records.length < 1 || records.length > BIBLIOTECA_MARC_IMPORT_MAX_RECORDS) {
    throw new Error(`O arquivo MARC deve conter de 1 a ${BIBLIOTECA_MARC_IMPORT_MAX_RECORDS} registros bibliográficos válidos.`);
  }

  const seen = new Set<string>();
  const duplicateIndexes: number[] = [];
  records.forEach((record, index) => {
    const key = marcCatalogKey(record);
    if (seen.has(key)) duplicateIndexes.push(index + 1);
    seen.add(key);
  });
  if (duplicateIndexes.length) {
    throw new Error(`Obras repetidas no arquivo MARC nas posições: ${duplicateIndexes.join(", ")}.`);
  }
  return records;
}

export function toCatalogImportItems(records: RemoteCatalogRecord[]) {
  return records.map((record) => ({
    titulo: record.title,
    autor: record.author,
    autores: record.author ? [{ nome: record.author, papel: "autor", ordem: 1 }] : [],
    editora: record.publisher,
    isbn: record.isbn,
    categoria: "",
    sinopse: "",
    publico: "Geral",
    edicao: record.edition,
    ano_publicacao: record.year ? Number(record.year) : null,
    descricao_fisica: record.physicalDescription,
    local_publicacao: record.place,
    classificacao: record.classification,
    numero_chamada: record.callNumber,
  }));
}
