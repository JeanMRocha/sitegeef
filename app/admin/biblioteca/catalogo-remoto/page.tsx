import Link from "next/link";
import { requireModuleAccess } from "@/lib/auth/permissions";
import { searchRemoteCatalog, type RemoteCatalogRecord } from "@/lib/biblioteca/sru-catalog";
import { searchZ3950Catalog } from "@/lib/biblioteca/z3950-catalog";
import { ArquivoCatalogacaoUpload } from "./arquivo-catalogacao-upload";

export const metadata = { title: "Catalogação remota - Biblioteca GEEF" };

function newWorkHref(record: RemoteCatalogRecord) {
  const values: Record<string, string> = {
    origem: "loc-sru",
    titulo: record.title,
    autor: record.author,
    editora: record.publisher,
    isbn: record.isbn,
    local_publicacao: record.place,
    edicao: record.edition,
    ano_publicacao: record.year,
    descricao_fisica: record.physicalDescription,
    classificacao: record.classification,
    numero_chamada: record.callNumber,
  };
  const params = new URLSearchParams();
  Object.entries(values).forEach(([key, value]) => {
    if (value) params.set(key, value);
  });
  return `/admin/biblioteca/nova-obra?${params.toString()}`;
}

export default async function CatalogoRemotoPage({ searchParams }: {
  searchParams: Promise<{ q?: string | string[]; fonte?: string | string[] }>;
}) {
  await requireModuleAccess("pode_biblioteca", ["bibliotecario"]);
  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";
  const source = params.fonte === "z3950" ? "z3950" : "sru";
  let results: { total: number; records: RemoteCatalogRecord[] } | null = null;
  let error = "";
  if (query) {
    try {
      results = source === "z3950" ? await searchZ3950Catalog(query) : await searchRemoteCatalog(query);
    } catch (cause) {
      error = cause instanceof Error ? cause.message : "Não foi possível consultar o catálogo remoto.";
    }
  }

  return (
    <div className="area-page">
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Catalogação remota</h1>
          <p className="admin-page-subtitle">Consulte registros MARC via SRU ou Z39.50 da Library of Congress e revise os dados antes de criar uma obra.</p>
        </div>
        <div className="module-grid align-start">
          <Link href="/api/admin/biblioteca/catalogo/exportar-marc?formato=marcxml" className="profile-form-btn profile-form-btn-secondary">Exportar MARCXML</Link>
          <Link href="/api/admin/biblioteca/catalogo/exportar-marc?formato=iso2709" className="profile-form-btn profile-form-btn-secondary">Exportar MARC21 (.mrc)</Link>
          <Link href="/admin/biblioteca" className="profile-form-btn profile-form-btn-secondary">Voltar à Biblioteca</Link>
        </div>
      </div>

      <section className="area-section">
        <form method="get" className="admin-card module-grid align-start">
          <label className="profile-form-field" style={{ flex: "1 1 24rem" }}>
            <span>Título ou ISBN</span>
            <input className="profile-form-input" name="q" minLength={2} maxLength={100} required defaultValue={query} placeholder="Ex.: The Divine Comedy ou 9780631141907" />
          </label>
          <label className="profile-form-field">
            <span>Protocolo</span>
            <select className="profile-form-input" name="fonte" defaultValue={source}>
              <option value="sru">SRU (HTTPS)</option>
              <option value="z3950">Z39.50 nativo</option>
            </select>
          </label>
          <button type="submit" className="profile-form-btn profile-form-btn-primary">Buscar na Library of Congress</button>
        </form>
      </section>

      <section className="area-section">
        <div className="area-callout" role="note">
          {source === "z3950" ? "A busca Z39.50 abre uma conexão com o catálogo LCDB da Library of Congress. " : "A consulta usa a fonte pública SRU da Library of Congress por HTTPS. "}Os registros podem estar em outro idioma ou edição; confirme os campos no formulário seguinte. Nenhum dado é gravado até você enviar a criação da obra.
        </div>
        {error ? <p className="area-callout" role="alert">{error}</p> : null}
        {results ? (
          <>
            <p className="text-sm-muted">{results.total.toLocaleString("pt-BR")} registro(s) encontrados. Exibindo até 10.</p>
            {results.records.length ? results.records.map((record) => (
              <article className="admin-card mb-1-5" key={record.id}>
                <div className="admin-page-header">
                  <div>
                    <h2 className="admin-page-title" style={{ fontSize: "1.15rem" }}>{record.title}</h2>
                    <p className="admin-page-subtitle">{record.author || "Autor não informado"}</p>
                  </div>
                  <Link className="profile-form-btn profile-form-btn-primary" href={newWorkHref(record)}>Revisar e criar obra</Link>
                </div>
                <dl className="module-grid">
                  {[
                    ["Editora", record.publisher],
                    ["Ano", record.year],
                    ["Edição", record.edition],
                    ["ISBN", record.isbn],
                    ["Local", record.place],
                    ["Descrição física", record.physicalDescription],
                    ["Classificação", record.classification],
                    ["Número de chamada", record.callNumber],
                    ["Controle LOC", record.id],
                  ].filter(([, value]) => value).map(([label, value]) => (
                    <div key={label}><dt className="text-sm-muted">{label}</dt><dd>{value}</dd></div>
                  ))}
                </dl>
              </article>
            )) : <div className="area-empty">A fonte não retornou registros compatíveis.</div>}
          </>
        ) : null}
      </section>

      <ArquivoCatalogacaoUpload />
    </div>
  );
}
