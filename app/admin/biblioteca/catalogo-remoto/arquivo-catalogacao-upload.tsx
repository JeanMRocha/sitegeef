"use client";

import { useState, type FormEvent } from "react";
import type { RemoteCatalogRecord } from "@/lib/biblioteca/sru-catalog";

type CatalogImportResult = { format: "marcxml" | "iso2709"; total: number; records: RemoteCatalogRecord[] };

function newWorkHref(record: RemoteCatalogRecord) {
  const params = new URLSearchParams({ origem: "marcxml", titulo: record.title });
  const values: Record<string, string> = {
    autor: record.author,
    editora: record.publisher,
    isbn: record.isbn,
    edicao: record.edition,
    ano_publicacao: record.year,
    local_publicacao: record.place,
    descricao_fisica: record.physicalDescription,
    classificacao: record.classification,
    numero_chamada: record.callNumber,
  };
  Object.entries(values).forEach(([key, value]) => { if (value) params.set(key, value); });
  return `/admin/biblioteca/nova-obra?${params.toString()}`;
}

export function ArquivoCatalogacaoUpload({ canOperate }: { canOperate: boolean }) {
  const [result, setResult] = useState<CatalogImportResult | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setResult(null);
    setPending(true);
    try {
      const response = await fetch("/api/admin/biblioteca/catalogo/importar-marc", {
        method: "POST",
        body: new FormData(event.currentTarget),
      });
      const body = await response.json() as CatalogImportResult | { error?: string };
      if (!response.ok || !("records" in body)) throw new Error("error" in body && body.error ? body.error : "Não foi possível ler o arquivo.");
      setResult(body);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível ler o arquivo.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="area-section">
      <div className="admin-card">
        <h2 className="admin-section-title">Importar arquivo bibliográfico</h2>
        <p className="text-sm-muted">Use esta opção para registros exportados de outros catálogos. O arquivo é lido nesta sessão e não é armazenado.</p>
        <form onSubmit={handleSubmit} className="module-grid align-start">
          <label className="profile-form-field" style={{ flex: "1 1 24rem" }}>
            <span>MARCXML ou MARC21 ISO 2709 (até 1 MB)</span>
            <input className="profile-form-input" type="file" name="arquivo" accept=".xml,.marcxml,.mrc,application/xml,text/xml,application/marc" required />
          </label>
          <button type="submit" className="profile-form-btn profile-form-btn-primary" disabled={pending}>
            {pending ? "Lendo arquivo..." : "Ler registros"}
          </button>
        </form>
        {error ? <p className="area-callout" role="alert">{error}</p> : null}
        {result ? (
          <div className="mt-1-5" aria-live="polite">
            <p className="text-sm-muted">{result.total} registro(s) no arquivo. Exibindo até 10.</p>
            {result.records.map((record) => (
              <article className="admin-card mb-1-5" key={record.id}>
                <div className="admin-page-header">
                  <div><h3 className="admin-page-title" style={{ fontSize: "1.1rem" }}>{record.title}</h3><p className="admin-page-subtitle">{record.author || "Autor não informado"}</p></div>
                  {canOperate && <a className="profile-form-btn profile-form-btn-primary" href={newWorkHref(record)}>Revisar e criar obra</a>}
                </div>
                <dl className="module-grid">
                  {[["Editora", record.publisher], ["Ano", record.year], ["Edição", record.edition], ["ISBN", record.isbn], ["Local", record.place], ["Descrição física", record.physicalDescription], ["Classificação", record.classification], ["Número de chamada", record.callNumber], ["Controle de origem", record.id]]
                    .filter(([, value]) => value)
                    .map(([label, value]) => <div key={label}><dt className="text-sm-muted">{label}</dt><dd>{value}</dd></div>)}
                </dl>
              </article>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}
