import Link from "next/link";
import { checkModuleAccess, requireModuleAccess } from "@/lib/auth/permissions";
import { searchRemoteCatalog, type RemoteCatalogRecord } from "@/lib/biblioteca/sru-catalog";
import { searchZ3950Catalog } from "@/lib/biblioteca/z3950-catalog";
import { ArquivoCatalogacaoUpload } from "./arquivo-catalogacao-upload";
import { createSlimsP2pSource, toggleSlimsP2pSource } from "./actions";
import { searchSlimsP2p } from "@/lib/biblioteca/slims-p2p-client";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Catalogação remota - Biblioteca GEEF" };

function newWorkHref(record: RemoteCatalogRecord, origin = "loc-sru") {
  const values: Record<string, string> = {
    origem: origin,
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
  searchParams: Promise<{ q?: string | string[]; fonte?: string | string[]; campo?: string | string[] }>;
}) {
  await requireModuleAccess("pode_biblioteca_consultar", ["bibliotecario"]);
  const canOperate = await checkModuleAccess("pode_biblioteca_operar", ["bibliotecario"]);
  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";
  const requestedSource = typeof params.fonte === "string" ? params.fonte : "sru";
  const field = params.campo === "title" || params.campo === "author" || params.campo === "isbn" ? params.campo : "keywords";
  const supabase = await createClient();
  const { data: p2pSources, error: sourcesError } = await supabase
    .from("biblioteca_servidores_p2p")
    .select("id,nome,url_base,ativo")
    .order("nome");
  if (sourcesError) throw new Error("Não foi possível carregar as fontes P2P cadastradas.");
  const selectedP2p = requestedSource.startsWith("slims:") ? p2pSources?.find((item) => item.id === requestedSource.slice(6) && item.ativo) : undefined;
  const source = selectedP2p ? requestedSource : requestedSource === "z3950" ? "z3950" : "sru";
  let results: { total: number; records: RemoteCatalogRecord[] } | null = null;
  let error = "";
  if (query) {
    try {
      results = selectedP2p
        ? await searchSlimsP2p(selectedP2p.url_base, query, field)
        : source === "z3950" ? await searchZ3950Catalog(query) : await searchRemoteCatalog(query);
    } catch (cause) {
      error = cause instanceof Error ? cause.message : "Não foi possível consultar o catálogo remoto.";
    }
  }

  return (
    <div className="area-page">
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Catalogação remota</h1>
          <p className="admin-page-subtitle">Consulte catálogos externos via SRU, Z39.50 ou SLiMS P2P e revise os dados antes de criar uma obra.</p>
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
              {(p2pSources ?? []).filter((item) => item.ativo).map((item) => <option key={item.id} value={`slims:${item.id}`}>SLiMS P2P — {item.nome}</option>)}
            </select>
          </label>
          {source.startsWith("slims:") ? (
            <label className="profile-form-field"><span>Campo</span><select className="profile-form-input" name="campo" defaultValue={field}><option value="keywords">Palavras-chave</option><option value="title">Título</option><option value="author">Autor</option><option value="isbn">ISBN</option></select></label>
          ) : null}
          <button type="submit" className="profile-form-btn profile-form-btn-primary">{selectedP2p ? "Buscar no servidor SLiMS" : "Buscar na Library of Congress"}</button>
        </form>
      </section>

      <section className="area-section">
        <h2 className="admin-page-title" style={{ fontSize: "1.2rem" }}>Servidores SLiMS P2P</h2>
        <p className="admin-page-subtitle">Cadastre catálogos públicos HTTPS. O endereço é resolvido e validado no cadastro e novamente, com IP fixado, em cada consulta.</p>
        {canOperate && <form action={createSlimsP2pSource} className="admin-card module-grid align-start">
          <label className="profile-form-field"><span>Nome da fonte</span><input className="profile-form-input" name="nome" required minLength={2} maxLength={80} placeholder="Biblioteca parceira" /></label>
          <label className="profile-form-field" style={{ flex: "1 1 28rem" }}><span>URL base HTTPS</span><input className="profile-form-input" type="url" name="url_base" required placeholder="https://biblioteca.exemplo.br/slims" /></label>
          <button type="submit" className="profile-form-btn profile-form-btn-primary">Adicionar fonte</button>
        </form>}
        {(p2pSources ?? []).length ? <div className="module-grid">{p2pSources!.map((item) => <article className="admin-card" key={item.id}><h3>{item.nome}</h3><p className="text-sm-muted">{item.url_base} · {item.ativo ? "Ativa" : "Inativa"}</p>{canOperate && <form action={toggleSlimsP2pSource}><input type="hidden" name="id" value={item.id} /><button type="submit" className="profile-form-btn profile-form-btn-secondary">{item.ativo ? "Desativar fonte" : "Reativar fonte"}</button></form>}</article>)}</div> : <div className="area-empty">Nenhuma fonte SLiMS cadastrada.</div>}
      </section>

      <section className="area-section">
        <div className="area-callout" role="note">
          {selectedP2p ? `A busca consulta ${selectedP2p.nome} pelo protocolo P2P do SLiMS, apenas em HTTPS. ` : source === "z3950" ? "A busca Z39.50 abre uma conexão com o catálogo LCDB da Library of Congress. " : "A consulta usa a fonte pública SRU da Library of Congress por HTTPS. "}Os registros podem estar em outro idioma ou edição; confirme os campos no formulário seguinte. Nenhum dado é gravado até você enviar a criação da obra.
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
                  {canOperate && <Link className="profile-form-btn profile-form-btn-primary" href={newWorkHref(record, selectedP2p ? "slims-p2p" : "loc-sru")}>Revisar e criar obra</Link>}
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
                {selectedP2p && (record.coverAvailable || record.digitalFiles?.length) ? (
                  <div className="area-callout" role="note">
                    {record.coverAvailable ? <p>A fonte informou uma capa disponível.</p> : null}
                    {record.digitalFiles?.length ? (
                      <>
                        <p>{record.digitalFiles.length} arquivo(s) digital(is) informado(s) pela fonte:</p>
                        <ul>{record.digitalFiles.map((file, index) => <li key={`${index}-${file.title}`}>{file.title}{file.mimeType ? ` · ${file.mimeType}` : ""}</li>)}</ul>
                      </>
                    ) : null}
                    <p>A prévia não baixa nem publica arquivos da fonte. Confira os direitos e use o fluxo de anexos da Biblioteca para adicionar um arquivo autorizado.</p>
                  </div>
                ) : null}
              </article>
            )) : <div className="area-empty">A fonte não retornou registros compatíveis.</div>}
          </>
        ) : null}
      </section>

      <ArquivoCatalogacaoUpload canOperate={canOperate} />
    </div>
  );
}
