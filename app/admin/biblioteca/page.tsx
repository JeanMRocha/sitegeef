import Link from "next/link";
import { getObras, type BibliotecaCatalogPageRow } from "./actions";
import { Suspense } from "react";
import { AdminPageTitleAdd } from '@/components/admin/admin-page-title-add';
import { checkModuleAccess } from '@/lib/auth/permissions';

export const metadata = {
  title: "Biblioteca - Admin GEEF",
};

type BibliotecaSearchParams = {
  page?: string;
  search?: string;
  sort?: string;
  direction?: string;
};

async function BibliotecaList({ searchParams }: { searchParams: BibliotecaSearchParams }) {
  const requestedPage = Number.parseInt(searchParams.page || "1", 10);
  const page = Number.isSafeInteger(requestedPage) ? Math.max(1, Math.min(requestedPage, 1_000_000)) : 1;
  const search = searchParams.search || "";
  const sort = (['titulo', 'isbn', 'exemplares', 'atualizado_em'].includes(searchParams.sort || '')
    ? searchParams.sort
    : 'titulo') as "titulo" | "isbn" | "exemplares" | "atualizado_em";
  const direction = searchParams.direction === 'desc' ? 'desc' : 'asc';

  const [{ obras, total, pageSize }, canOperate] = await Promise.all([
    getObras(page, search, sort, direction),
    checkModuleAccess('pode_biblioteca_operar', ['bibliotecario']),
  ]);
  const obraList = obras as BibliotecaCatalogPageRow[];
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="area-page">
      <div className="admin-page-header">
        {canOperate
          ? <AdminPageTitleAdd title="Biblioteca" href="/admin/biblioteca/nova-obra" label="Adicionar obra" />
          : <h1 className="admin-page-title">Biblioteca</h1>}
        <Link href="/admin/biblioteca/catalogo-remoto" className="profile-form-btn profile-form-btn-secondary">Copiar de catálogo remoto</Link>
        <Link href="/admin/biblioteca/regras" className="profile-form-btn profile-form-btn-secondary">Regras de empréstimo</Link>
        <Link href="/admin/biblioteca/relatorios" className="profile-form-btn profile-form-btn-secondary">Relatórios</Link>
        <Link href="/admin/biblioteca/visitas" className="profile-form-btn profile-form-btn-secondary">Visitas</Link>
        <Link href="/admin/biblioteca/multas" className="profile-form-btn profile-form-btn-secondary">Multas</Link>
        <Link href="/admin/biblioteca/associados" className="profile-form-btn profile-form-btn-secondary">Associados</Link>
        <Link href="/admin/biblioteca/inventarios" className="profile-form-btn profile-form-btn-secondary">Inventário do acervo</Link>
        <Link href="/admin/biblioteca/seriados" className="profile-form-btn profile-form-btn-secondary">Periódicos e fascículos</Link>
        <Link href="/admin/biblioteca/aquisicoes" className="profile-form-btn profile-form-btn-secondary">Pedidos de aquisição</Link>
        {canOperate && <>
          <Link href="/api/admin/biblioteca/catalogo/exportar?tipo=bibliografia" className="profile-form-btn profile-form-btn-secondary">Exportar bibliografia CSV</Link>
          <Link href="/admin/biblioteca/importar-catalogo" className="profile-form-btn profile-form-btn-secondary">Importar bibliografia CSV</Link>
          <Link href="/admin/biblioteca/importar-exemplares" className="profile-form-btn profile-form-btn-secondary">Importar exemplares CSV</Link>
          <Link href="/api/admin/biblioteca/catalogo/exportar?tipo=exemplares" className="profile-form-btn profile-form-btn-secondary">Exportar exemplares CSV</Link>
        </>}
        <Link href="/admin/biblioteca/cadastros" className="profile-form-btn profile-form-btn-secondary">Cadastros do catálogo</Link>
        <Link href="/admin/biblioteca/sistema" className="profile-form-btn profile-form-btn-secondary">Sistema da Biblioteca</Link>
        <Link href="/admin/biblioteca/etiquetas" className="profile-form-btn profile-form-btn-secondary">Etiquetas</Link>
        <Link href="/admin/biblioteca/acervo-digital" className="profile-form-btn profile-form-btn-secondary">Acervo digital</Link>
      </div>

      <section className="area-section">
        <div className="table-surface library-filter-surface">
          <form method="get" className="module-grid align-start">
            <label className="profile-form-field library-search-field">
              <span>Buscar por título, autor ou ISBN</span>
              <input type="text" name="search" placeholder="Buscar por título, autor ou ISBN..." defaultValue={search} className="profile-form-input" />
            </label>
            <label className="profile-form-field">
              <span>Ordenar por</span>
              <select name="sort" defaultValue={sort} className="profile-form-input">
                <option value="titulo">Título</option>
                <option value="isbn">ISBN</option>
                <option value="exemplares">Quantidade de exemplares</option>
                <option value="atualizado_em">Atualização do catálogo</option>
              </select>
            </label>
            <label className="profile-form-field">
              <span>Ordem</span>
              <select name="direction" defaultValue={direction} className="profile-form-input">
                <option value="asc">Crescente</option>
                <option value="desc">Decrescente</option>
              </select>
            </label>
            <div className="area-panel-item">
              <button type="submit" className="profile-form-btn profile-form-btn-primary">Aplicar</button>
            </div>
            <div className="area-panel-item">
              {search ? <Link href={`/admin/biblioteca?sort=${sort}&direction=${direction}`} className="profile-form-btn profile-form-btn-secondary">Limpar busca</Link> : null}
            </div>
          </form>
        </div>
      </section>

      <section className="area-section">
        <div className="table-surface">
          {obraList.length === 0 ? (
            <div className="area-empty">
              <p>{search ? "Nenhuma obra encontrada." : "Nenhuma obra cadastrada."}</p>
              <Link href="/admin/biblioteca/nova-obra" className="profile-form-btn profile-form-btn-primary">
                Adicionar primeira obra
              </Link>
            </div>
          ) : (
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Título</th>
                  <th>Autor</th>
                  <th>ISBN</th>
                  <th>Categoria</th>
                  <th>Público</th>
                  <th>Exemplares</th>
                  <th>Ação</th>
                </tr>
              </thead>
              <tbody>
                {obraList.map((obra) => (
                  <tr key={obra.id}>
                    <td><strong>{obra.titulo}</strong></td>
                    <td className="text-sm-muted">{obra.autor || "—"}</td>
                    <td>{obra.isbn || "—"}</td>
                    <td>
                      {obra.categoria ? <span className="tag">{obra.categoria}</span> : "—"}
                    </td>
                    <td>
                      <span className="inline-status inline-status-success">
                        {obra.publico}
                      </span>
                    </td>
                    <td className="table-cell-center"><strong>{obra.copias || 0}</strong></td>
                    <td>
                      <Link href={`/admin/biblioteca/${obra.id}`} className="profile-form-btn profile-form-btn-secondary">
                        Editar
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {totalPages > 1 && (
        <div className="page-pagination">
          {page > 1 && (
            <Link href={`/admin/biblioteca?page=${page - 1}&sort=${sort}&direction=${direction}${search ? `&search=${encodeURIComponent(search)}` : ""}`} className="profile-form-btn profile-form-btn-secondary">
              Anterior
            </Link>
          )}
          <span className="page-pagination-label">
            Página {page} de {totalPages}
          </span>
          {page < totalPages && (
            <Link href={`/admin/biblioteca?page=${page + 1}&sort=${sort}&direction=${direction}${search ? `&search=${encodeURIComponent(search)}` : ""}`} className="profile-form-btn profile-form-btn-secondary">
              Próxima
            </Link>
          )}
        </div>
      )}
    </div>
  );
}

type BibliotecaPageParams = {
  page?: string;
  search?: string;
};

export default async function BibliotecaPage({ searchParams }: { searchParams: Promise<BibliotecaPageParams> }) {
  const resolvedSearchParams = await searchParams;
  return (
    <Suspense fallback={<div className="suspense-center">Carregando...</div>}>
      <BibliotecaList searchParams={resolvedSearchParams} />
    </Suspense>
  );
}
