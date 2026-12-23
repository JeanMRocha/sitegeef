"use client";

import { useRef, useState, type FormEvent } from "react";
import type { RemoteCatalogRecord } from "@/lib/biblioteca/sru-catalog";

type CatalogImportPreview = {
  format: "marcxml" | "iso2709";
  total: number;
  novos: number;
  existentes: number;
  records: Array<RemoteCatalogRecord & { exists: boolean }>;
};

type CatalogImportResult = { created?: number; skipped?: number; subjectsLinked?: number };

function newWorkHref(record: RemoteCatalogRecord) {
  const params = new URLSearchParams({ origem: "marcxml", titulo: record.title });
  const values: Record<string, string> = {
    autor: record.author,
    categoria: record.subjects?.[0] ?? "",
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
  const formRef = useRef<HTMLFormElement>(null);
  const [preview, setPreview] = useState<CatalogImportPreview | null>(null);
  const [result, setResult] = useState<CatalogImportResult | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [page, setPage] = useState(0);
  const [reviewedPages, setReviewedPages] = useState<number[]>([]);

  async function submitImport(action: "prever" | "importar") {
    const form = formRef.current;
    if (!form) return;
    const body = new FormData(form);
    body.set("acao", action);
    if (action === "importar") body.set("confirmacao", confirmed ? "sim" : "nao");
    setError("");
    setPending(true);
    try {
      const response = await fetch("/api/admin/biblioteca/catalogo/importar-marc", { method: "POST", body });
      const payload = await response.json() as CatalogImportPreview & { result?: CatalogImportResult; error?: string };
      if (!response.ok) throw new Error(payload.error || "Não foi possível processar o arquivo.");
      if (action === "prever") {
        setPreview(payload);
        setResult(null);
        setConfirmed(false);
        setPage(0);
        setReviewedPages([0]);
      } else {
        setResult(payload.result ?? {});
        setPreview(null);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível processar o arquivo.");
    } finally {
      setPending(false);
    }
  }

  function handlePreview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitImport("prever");
  }

  const pageSize = 20;
  const pageCount = preview ? Math.ceil(preview.records.length / pageSize) : 0;
  const pageRecords = preview?.records.slice(page * pageSize, (page + 1) * pageSize) ?? [];
  const allPagesReviewed = pageCount > 0 && reviewedPages.length === pageCount;

  function goToPage(nextPage: number) {
    setPage(nextPage);
    setReviewedPages((current) => current.includes(nextPage) ? current : [...current, nextPage]);
    setConfirmed(false);
  }

  return (
    <section className="area-section">
      <div className="admin-card">
        <h2 className="admin-section-title">Importar arquivo bibliográfico</h2>
        <p className="text-sm-muted">O arquivo é lido nesta sessão e não é armazenado. A importação aceita até 500 registros por vez.</p>
        <form ref={formRef} onSubmit={handlePreview} className="module-grid align-start">
          <label className="profile-form-field" style={{ flex: "1 1 24rem" }}>
            <span>MARCXML ou MARC21 ISO 2709 (até 1 MB)</span>
            <input className="profile-form-input" type="file" name="arquivo" accept=".xml,.marcxml,.mrc,application/xml,text/xml,application/marc" required onChange={() => { setPreview(null); setResult(null); setConfirmed(false); setReviewedPages([]); setError(""); }} />
          </label>
          <button type="submit" className="profile-form-btn profile-form-btn-primary" disabled={pending}>
            {pending ? "Lendo arquivo..." : "Validar prévia"}
          </button>
        </form>
        {error ? <p className="area-callout" role="alert">{error}</p> : null}
        {result ? (
          <p className="area-callout" role="status">Importação concluída: {result.created ?? 0} obra(s) criada(s), {result.skipped ?? 0} registro(s) já existente(s) ignorado(s) e {result.subjectsLinked ?? 0} assunto(s) vinculado(s).</p>
        ) : null}
        {preview ? (
          <div className="mt-1-5" aria-live="polite">
            <p className="text-sm-muted">
              {preview.total} registro(s) válidos em {preview.format === "marcxml" ? "MARCXML" : "MARC21 ISO 2709"}: {preview.novos} novo(s), {preview.existentes} já existente(s). A gravação ignora registros existentes e não altera metadados do catálogo.
            </p>
            {pageRecords.map((record) => (
              <article className="admin-card mb-1-5" key={`${record.id}-${page}`}>
                <div className="admin-page-header">
                  <div>
                    <h3 className="admin-page-title" style={{ fontSize: "1.1rem" }}>{record.title}</h3>
                    <p className="admin-page-subtitle">{record.authors?.map((author) => author.name).join("; ") || record.author || "Autor não informado"} · {record.exists ? "Já existe no catálogo" : "Nova obra"}</p>
                  </div>
                  {canOperate && !record.exists ? <a className="profile-form-btn profile-form-btn-secondary" href={newWorkHref(record)}>Revisar individualmente</a> : null}
                </div>
                <dl className="module-grid">
                  {[ ["Editora", record.publisher], ["Ano", record.year], ["Edição", record.edition], ["ISBN", record.isbn], ["Assuntos MARC", record.subjects?.join("; ") ?? ""], ["Local", record.place], ["Descrição física", record.physicalDescription], ["Classificação", record.classification], ["Número de chamada", record.callNumber], ["Controle de origem", record.id] ]
                    .filter(([, value]) => value)
                    .map(([label, value]) => <div key={label}><dt className="text-sm-muted">{label}</dt><dd>{value}</dd></div>)}
                </dl>
              </article>
            ))}
            {pageCount > 1 ? (
              <nav className="module-grid" aria-label="Paginação da prévia">
                <button type="button" className="profile-form-btn profile-form-btn-secondary" disabled={page === 0} onClick={() => goToPage(page - 1)}>Anterior</button>
                <span className="text-sm-muted" aria-live="polite">Página {page + 1} de {pageCount} · {reviewedPages.length} revisada(s)</span>
                <button type="button" className="profile-form-btn profile-form-btn-secondary" disabled={page + 1 >= pageCount} onClick={() => goToPage(page + 1)}>Próxima</button>
              </nav>
            ) : null}
            {canOperate ? (
              <div className="admin-card mt-1-5">
                <label className="module-grid align-start">
                  <input type="checkbox" checked={confirmed} disabled={pending || preview.novos === 0 || !allPagesReviewed} onChange={(event) => setConfirmed(event.currentTarget.checked)} />
                  <span>Revisei os {preview.total} registros da prévia e autorizo criar as {preview.novos} obra(s) nova(s).</span>
                </label>
                {!allPagesReviewed ? <p className="text-sm-muted">Navegue pelas {pageCount} páginas da prévia para habilitar a confirmação.</p> : null}
                <button type="button" className="profile-form-btn profile-form-btn-primary mt-1" disabled={pending || !confirmed || preview.novos === 0 || !allPagesReviewed} onClick={() => void submitImport("importar")}>
                  {pending ? "Importando..." : `Importar ${preview.novos} obra(s) nova(s)`}
                </button>
              </div>
            ) : <p className="text-sm-muted">Seu perfil permite consultar a prévia. Solicite a permissão de operação para importar obras.</p>}
          </div>
        ) : null}
      </div>
    </section>
  );
}
