import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { countAvailableLibraryCopies, listPublicLibraryBooksPage, type PublicLibrarySort } from "@/lib/biblioteca/public-biblioteca";
import { parsePublicCatalogCqlQuery, PublicCatalogCqlError } from "@/lib/biblioteca/public-cql";
import { getPublicBookCoverUrl } from "@/lib/biblioteca/public-cover";
import { createClient } from "@/lib/supabase/server";
import { createReaderReservation } from "../actions";
import { PublicHero } from "@/components/public-hero";

export const metadata: Metadata = {
  title: "Livros | Biblioteca GEEF",
  description: "Consulte os livros disponíveis no acervo da biblioteca do GEEF.",
  alternates: { types: { 'application/rss+xml': '/api/biblioteca/rss' } },
};

type SearchValue = string | string[] | undefined;
type SearchParams = {
  cql?: SearchValue;
  busca?: SearchValue;
  titulo?: SearchValue;
  autor?: SearchValue;
  editora?: SearchValue;
  categoria?: SearchValue;
  isbn?: SearchValue;
  idioma?: SearchValue;
  serie?: SearchValue;
  page?: SearchValue;
  ordem?: SearchValue;
  disponibilidade?: SearchValue;
};

export default async function BibliotecaLivrosPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const value = (entry: SearchValue) => (Array.isArray(entry) ? entry[0] : entry ?? '').trim().slice(0, 120);
  const cql = (Array.isArray(params.cql) ? params.cql[0] : params.cql ?? '').trim().slice(0, 500);
  const filters = {
    cql,
    busca: value(params.busca),
    titulo: value(params.titulo),
    autor: value(params.autor),
    editora: value(params.editora),
    categoria: value(params.categoria),
    isbn: value(params.isbn),
    idioma: value(params.idioma),
    serie: value(params.serie),
  };
  const requestedSort = value(params.ordem);
  const requestedOrder: PublicLibrarySort = requestedSort === 'titulo_desc' ? 'titulo_desc' : 'titulo_asc';
  const requestedAvailability = value(params.disponibilidade);
  const availabilityOnly = requestedAvailability === 'disponiveis';
  const rawPage = value(params.page);
  const parsedPage = Number(rawPage);
  const requestedPage = Number.isSafeInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1;
  const hasSearch = Object.values(filters).some(Boolean) || availabilityOnly;
  const hasAdvancedSearch = Object.entries(filters).some(([key, entry]) => !['busca', 'cql'].includes(key) && Boolean(entry));
  let cqlError = '';
  let cqlSort: PublicLibrarySort | null = null;
  if (cql) {
    try {
      const cqlSortKeys = parsePublicCatalogCqlQuery(cql).sort;
      if (cqlSortKeys?.length === 1 && cqlSortKeys[0].field === 'title') {
        cqlSort = cqlSortKeys[0].direction === 'desc' ? 'titulo_desc' : 'titulo_asc';
      }
    }
    catch (error) { cqlError = error instanceof PublicCatalogCqlError ? error.message : 'Consulta CQL inválida.'; }
  }
  const sort = cqlSort ?? requestedOrder;
  const pageResult = cqlError
    ? { books: [], page: 1, pageSize: 24, total: 0, totalPages: 1 }
    : await listPublicLibraryBooksPage(filters, requestedPage, 24, sort, availabilityOnly);
  if ((rawPage && String(pageResult.page) !== rawPage)
    || (requestedSort && requestedSort !== sort)
    || (requestedAvailability && requestedAvailability !== 'disponiveis')) {
    const query = new URLSearchParams();
    Object.entries(filters).forEach(([key, entry]) => { if (entry) query.set(key, entry); });
    if (pageResult.page > 1) query.set('page', String(pageResult.page));
    if (sort !== 'titulo_asc') query.set('ordem', sort);
    if (availabilityOnly) query.set('disponibilidade', 'disponiveis');
    redirect(`/biblioteca/livros${query.size ? `?${query.toString()}` : ''}`);
  }
  const publicBooks = pageResult.books;
  const catalogIds = [...new Set(publicBooks.map((book) => (book as typeof book & { livro_id?: string }).livro_id).filter((id): id is string => Boolean(id)))];
  const supabase = await createClient();
  const memberDocuments = catalogIds.length
    ? await (supabase as any).from('biblioteca_acervo_digital')
      .select('id,livro_id,titulo,nome_arquivo')
      .in('livro_id', catalogIds)
      .eq('ativo', true)
      .eq('publicado', true)
      .eq('visibilidade', 'associados')
    : { data: [], error: null };
  const memberDocumentsByBook = new Map<string, Array<{ id: string; titulo: string; nome_arquivo: string }>>();
  if (!memberDocuments.error) {
    for (const document of memberDocuments.data ?? []) {
      memberDocumentsByBook.set(document.livro_id, [...(memberDocumentsByBook.get(document.livro_id) ?? []), document]);
    }
  }
  const books = publicBooks.map((book) => {
    const livroId = (book as typeof book & { livro_id?: string }).livro_id;
    const visibleMemberDocuments = livroId ? memberDocumentsByBook.get(livroId) ?? [] : [];
    return {
      ...book,
      documentos_digitais: [...book.documentos_digitais, ...visibleMemberDocuments],
    };
  });

  return (
    <main className="content-page content-page--public-flow biblioteca-books-page">
      <PublicHero
        image="salao"
        title="Livros"
        breadcrumb={{ homeLabel: "Início", currentLabel: "Biblioteca" }}
        action={
          <Link href="/biblioteca/leitor" className="content-hero-action">
            Área do leitor
          </Link>
        }
        compact
      />

      <section className="biblioteca-books-catalog" aria-labelledby="biblioteca-books-title">
        <form method="get" className="biblioteca-books-toolbar" role="search">
          <div className="biblioteca-books-toolbar-row">
            <div className="biblioteca-books-toolbar-title">
              <h2 id="biblioteca-books-title">Acervo</h2>
              <span className="biblioteca-books-count">
                {pageResult.total} {pageResult.total === 1 ? "livro" : "livros"}
              </span>
            </div>

            <div className="biblioteca-books-toolbar-controls">
              <div className="biblioteca-search-bar">
                <label htmlFor="biblioteca-books-search-input" className="sr-only">Buscar no catálogo</label>
                <input
                  id="biblioteca-books-search-input"
                  name="busca"
                  maxLength={120}
                  defaultValue={filters.busca}
                  placeholder="Buscar livros..."
                />
                <button type="submit" className="biblioteca-search-submit">Buscar</button>
              </div>

              <details
                className="biblioteca-filters-disclosure"
                open={Boolean(cql) || hasAdvancedSearch || availabilityOnly || sort !== 'titulo_asc' || undefined}
              >
                <summary className="biblioteca-filters-trigger">
                  Filtros{hasSearch ? " ·" : ""}
                </summary>

                <div className="biblioteca-filters-panel">
                  <div className="biblioteca-filters-grid">
                    <label htmlFor="biblioteca-books-sort">
                      Ordenar por
                      <select id="biblioteca-books-sort" name="ordem" defaultValue={sort}>
                        <option value="titulo_asc">Título: A a Z</option>
                        <option value="titulo_desc">Título: Z a A</option>
                      </select>
                    </label>
                    <label htmlFor="biblioteca-books-availability">
                      Disponibilidade
                      <select id="biblioteca-books-availability" name="disponibilidade" defaultValue={availabilityOnly ? 'disponiveis' : 'todos'}>
                        <option value="todos">Todos os livros</option>
                        <option value="disponiveis">Somente disponíveis</option>
                      </select>
                    </label>
                    <label>Título<input name="titulo" maxLength={120} defaultValue={filters.titulo} /></label>
                    <label>Autor<input name="autor" maxLength={120} defaultValue={filters.autor} /></label>
                    <label>Editora<input name="editora" maxLength={120} defaultValue={filters.editora} /></label>
                    <label>Categoria<input name="categoria" maxLength={120} defaultValue={filters.categoria} /></label>
                    <label>ISBN<input name="isbn" maxLength={120} defaultValue={filters.isbn} /></label>
                    <label>Idioma<input name="idioma" maxLength={120} defaultValue={filters.idioma} /></label>
                    <label>Série<input name="serie" maxLength={120} defaultValue={filters.serie} /></label>
                    <label className="biblioteca-books-cql-field">
                      Consulta CQL
                      <input name="cql" maxLength={500} defaultValue={cql} placeholder={'title = "Kardec" AND subject = espiritismo'} aria-describedby="biblioteca-books-cql-help" />
                    </label>
                  </div>
                  <p id="biblioteca-books-cql-help" className="biblioteca-cql-hint">
                    Aceita campos Dublin Core, Bath e Bib com AND, OR, NOT, prox e sortBy. Quando preenchida, a consulta CQL substitui os demais campos.
                  </p>
                  <div className="biblioteca-books-search-actions">
                    <button type="submit" className="button button-primary">Aplicar filtros</button>
                    {hasSearch && <Link href="/biblioteca/livros" className="button button-secondary">Limpar</Link>}
                  </div>
                </div>
              </details>

              {hasSearch && (
                <Link href="/biblioteca/livros" className="biblioteca-clear-link" title="Limpar filtros" aria-label="Limpar filtros">
                  ×
                </Link>
              )}

              <Link
                className="biblioteca-rss-icon"
                href="/api/biblioteca/rss"
                type="application/rss+xml"
                title="Assinar atualizações (RSS)"
                aria-label="Assinar atualizações (RSS)"
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M4 11a9 9 0 0 1 9 9" />
                  <path d="M4 4a16 16 0 0 1 16 16" />
                  <circle cx="5" cy="19" r="1.2" fill="currentColor" stroke="none" />
                </svg>
              </Link>
            </div>
          </div>
        </form>

        {cqlError ? <p className="form-error" role="alert">{cqlError}</p> : books.length === 0 ? (
          <div className="biblioteca-books-empty">
            <h2>{hasSearch ? "Nenhum livro encontrado" : "Nenhum livro cadastrado"}</h2>
            <p>{hasSearch ? "Tente ajustar os termos ou remover algum filtro." : "O catálogo será exibido assim que houver obras cadastradas no acervo."}</p>
          </div>
        ) : (
          <div className="biblioteca-books-grid">
            {books.map((book) => {
              const available = countAvailableLibraryCopies(book);
              const coverUrl = getPublicBookCoverUrl(book.capa_url);
              return (
                <article key={book.id} className="biblioteca-book-card">
                  {coverUrl && <Link href={`/biblioteca/livros/${book.id}`} className="biblioteca-book-cover-link" aria-label={`Ver detalhes de ${book.titulo}`}><Image src={coverUrl} alt={`Capa de ${book.titulo}`} width={160} height={220} sizes="(max-width: 680px) 40vw, 160px" referrerPolicy="no-referrer" className="biblioteca-book-cover" /></Link>}
                  <div className="biblioteca-book-card-header">
                    <h3><Link href={`/biblioteca/livros/${book.id}`}>{book.titulo}</Link></h3>
                    <span className={`biblioteca-book-status${available ? " is-available" : ""}`}>{available ? `${available} disponível${available === 1 ? "" : "eis"}` : "Indisponível"}</span>
                  </div>
                  {book.autor && <p className="biblioteca-book-author">{book.autor}</p>}
                  <div className="biblioteca-book-meta">
                    {book.marcadores.map((marker) => marker.url
                      ? <a key={marker.id} href={marker.url} target="_blank" rel="noreferrer">{marker.nome}</a>
                      : <span key={marker.id}>{marker.nome}</span>)}
                    {book.campos_personalizados.map((field) => field.tipo === 'url'
                      ? <span key={field.id}>{field.nome}: <a href={field.valor} target="_blank" rel="noreferrer">{field.valor}</a></span>
                      : <span key={field.id}>{field.nome}: {field.tipo === 'booleano' ? field.valor === 'true' ? 'Sim' : 'Não' : field.valor}</span>)}
                    {book.assuntos.length ? book.assuntos.map((subject) => <span key={subject.id}>{subject.nome}</span>) : book.categoria && <span>{book.categoria}</span>}
                    {book.editora && <span>{book.editora}</span>}
                    {book.livro[0]?.idioma && <span>Idioma: {book.livro[0].idioma}</span>}
                    {book.livro[0]?.serie && <span>Série: {book.livro[0].serie}</span>}
                    {book.livro[0]?.edicao && <span>Edição: {book.livro[0].edicao}</span>}
                    {book.livro[0]?.ano_publicacao && <span>Ano: {book.livro[0].ano_publicacao}</span>}
                    {book.livro[0]?.descricao_fisica && <span>{book.livro[0].descricao_fisica}</span>}
                    {book.livro[0]?.local_publicacao && <span>Local de publicação: {book.livro[0].local_publicacao}</span>}
                    {book.livro[0]?.classificacao && <span>Classificação: {book.livro[0].classificacao}</span>}
                    {book.livro[0]?.numero_chamada && <span>Número de chamada: {book.livro[0].numero_chamada}</span>}
                    {book.livro[0]?.isbn && <span>ISBN: {book.livro[0].isbn}</span>}
                    {book.livro[0]?.identificadores?.map((identifier) => <span key={`${identifier.tipo}:${identifier.valor}`}>{identifier.tipo.toUpperCase()}: {identifier.valor}</span>)}
                    {book.publico && <span>{book.publico}</span>}
                  </div>
                  {book.sinopse && <p className="biblioteca-book-summary">{book.sinopse}</p>}
                  {(book.documentos_digitais ?? []).length > 0 && <div className="biblioteca-book-digital"><h4>Acervo digital</h4><ul>{(book.documentos_digitais ?? []).map((document) => { const format = document.nome_arquivo?.split('.').pop()?.toUpperCase() ?? 'ARQUIVO'; return <li key={document.id}><a href={`/api/biblioteca/documentos/${document.id}`}>{document.titulo} ({format})</a></li>; })}</ul></div>}
                  <form action={async () => {
                    'use server';
                    await createReaderReservation(book.id);
                  }}>
                    <button type="submit" className="button button-secondary">Reservar</button>
                  </form>
                </article>
              );
            })}
          </div>
        )}
        {pageResult.totalPages > 1 && (
          <nav className="biblioteca-books-pagination" aria-label="Paginação do catálogo">
            {pageResult.page > 1
              ? <Link className="button button-secondary" href={pageHref(filters, pageResult.page - 1, sort, availabilityOnly)} rel="prev">Página anterior</Link>
              : <span />}
            <span aria-current="page">Página {pageResult.page} de {pageResult.totalPages}</span>
            {pageResult.page < pageResult.totalPages
              ? <Link className="button button-secondary" href={pageHref(filters, pageResult.page + 1, sort, availabilityOnly)} rel="next">Próxima página</Link>
              : <span />}
          </nav>
        )}
      </section>
    </main>
  );
}

function pageHref(filters: Record<string, string>, page: number, sort: PublicLibrarySort, availabilityOnly: boolean) {
  const query = new URLSearchParams();
  Object.entries(filters).forEach(([key, entry]) => { if (entry) query.set(key, entry); });
  if (page > 1) query.set('page', String(page));
  if (sort !== 'titulo_asc') query.set('ordem', sort);
  if (availabilityOnly) query.set('disponibilidade', 'disponiveis');
  return `/biblioteca/livros?${query.toString()}`;
}
