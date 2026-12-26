import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { countAvailableLibraryCopies, listPublicLibraryBooksPage, type PublicLibrarySort } from "@/lib/biblioteca/public-biblioteca";
import { parsePublicCatalogCqlQuery, PublicCatalogCqlError } from "@/lib/biblioteca/public-cql";
import { getPublicBookCoverUrl } from "@/lib/biblioteca/public-cover";
import { PublicHero } from "@/components/public-hero";
import { rotaExibeBreadcrumb, rotaUsaMenuIcones } from "@/lib/menu-icones";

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
  const books = pageResult.books;

  return (
    <main className="content-page content-page--public-flow biblioteca-books-page">
      <PublicHero
        image="historia-estudo"
        title="Livros"
        breadcrumb={
          rotaExibeBreadcrumb("/biblioteca/livros")
            ? { homeLabel: "Início", currentLabel: "Biblioteca" }
            : undefined
        }
        menuIcones={rotaUsaMenuIcones("/biblioteca/livros")}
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
          <div className="biblioteca-shelf-grid">
            {books.map((book, index) => {
              const available = countAvailableLibraryCopies(book);
              const coverUrl = getPublicBookCoverUrl(book.capa_url);
              const availabilityLabel = available ? "Disponível" : "Indisponível";
              const linkLabel = `${book.titulo}${book.autor ? ` — ${book.autor}` : ""} (${availabilityLabel})`;
              return (
                <Link
                  key={book.id}
                  href={`/biblioteca/livros/${book.id}`}
                  className="biblioteca-shelf-item"
                  aria-label={linkLabel}
                >
                  {coverUrl ? (
                    <>
                      <Image
                        src={coverUrl}
                        alt={`Capa de ${book.titulo}`}
                        fill
                        sizes="(max-width: 640px) 46vw, (max-width: 1024px) 28vw, 210px"
                        referrerPolicy="no-referrer"
                        className="biblioteca-shelf-cover"
                      />
                      <div className="biblioteca-shelf-overlay">
                        <h3>{book.titulo}</h3>
                        {book.autor && <span className="biblioteca-shelf-author">{book.autor}</span>}
                      </div>
                    </>
                  ) : (
                    <div className={`biblioteca-shelf-fallback biblioteca-shelf-fallback--tone-${index % 3}`}>
                      <span className="biblioteca-shelf-fallback-title">{book.titulo}</span>
                      {book.autor && <span className="biblioteca-shelf-fallback-author">{book.autor}</span>}
                    </div>
                  )}
                  <span className={`biblioteca-shelf-badge${available ? " is-available" : ""}`}>
                    {availabilityLabel}
                  </span>
                </Link>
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
