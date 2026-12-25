export const catalogIdentifierTypes = ['isbn', 'issn', 'doi', 'oclc', 'codigo_barras', 'outro'] as const;
export type CatalogIdentifierType = typeof catalogIdentifierTypes[number];
export type CatalogIdentifier = { id: string; tipo: CatalogIdentifierType; valor: string; observacao: string | null; criado_em: string };
export const catalogIdentifierLabels: Record<CatalogIdentifierType, string> = {
  isbn: 'ISBN', issn: 'ISSN', doi: 'DOI', oclc: 'OCLC', codigo_barras: 'Código de barras', outro: 'Outro',
};
