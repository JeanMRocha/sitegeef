import Link from 'next/link';
import { getAcquisitionReport } from '../actions';

export const metadata = { title: 'Relatório de aquisições - Biblioteca GEEF' };

const statuses: Record<string, string> = {
  rascunho: 'Rascunho', solicitado: 'Solicitado', aprovado: 'Aprovado',
  parcial: 'Recebido parcialmente', recebido: 'Recebido', cancelado: 'Cancelado',
};

function money(value: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
}

export default async function BibliotecaRelatorioAquisicoesPage({ searchParams }: {
  searchParams: Promise<{ from?: string; to?: string; status?: string; supplierId?: string }>;
}) {
  const filters = await searchParams;
  const { orders, suppliers } = await getAcquisitionReport(filters);
  const rows = orders.map((order: any) => {
    const supplier = Array.isArray(order.biblioteca_fornecedores) ? order.biblioteca_fornecedores[0] : order.biblioteca_fornecedores;
    const items = order.biblioteca_itens_pedido_aquisicao ?? [];
    const quote = (order.biblioteca_cotacoes_aquisicao ?? []).find((item: any) => item.selecionada);
    const requested = items.reduce((sum: number, item: any) => sum + Number(item.quantidade_solicitada ?? 0), 0);
    const received = items.reduce((sum: number, item: any) => sum + Number(item.quantidade_recebida ?? 0), 0);
    const pricesComplete = items.length > 0 && items.every((item: any) => item.preco_unitario !== null && item.preco_unitario !== undefined);
    const total = pricesComplete ? items.reduce((sum: number, item: any) => sum + Number(item.preco_unitario) * Number(item.quantidade_solicitada ?? 0), 0) + Number(quote?.frete ?? 0) : null;
    return { ...order, supplierName: supplier?.nome ?? 'Fornecedor removido', requested, received, total };
  });
  const totalRequested = rows.reduce((sum: number, row: any) => sum + row.requested, 0);
  const totalReceived = rows.reduce((sum: number, row: any) => sum + row.received, 0);
  const totalEstimated = rows.reduce((sum: number, row: any) => sum + (row.total ?? 0), 0);
  const completeEstimates = rows.filter((row: any) => row.total !== null).length;
  const csvQuery = new URLSearchParams(Object.entries(filters).filter((entry): entry is [string, string] => typeof entry[1] === 'string' && Boolean(entry[1]))).toString();

  return <div className="area-page">
    <div className="admin-page-header"><div><h1 className="admin-page-title">Relatório de aquisições</h1><p className="admin-page-subtitle">Pedidos, quantidades recebidas e valores registrados. O valor é estimativo e não representa lançamento financeiro.</p></div><div className="module-grid align-start"><Link href={`/api/admin/biblioteca/aquisicoes/relatorio${csvQuery ? `?${csvQuery}` : ''}`} className="profile-form-btn profile-form-btn-primary">Exportar CSV</Link><Link href="/admin/biblioteca/aquisicoes" className="profile-form-btn profile-form-btn-secondary">Voltar aos pedidos</Link></div></div>
    <section className="area-section"><h2>Filtros</h2><form method="get" className="admin-form module-grid align-start">
      <label className="profile-form-field"><span>Pedido criado a partir de</span><input type="date" name="from" defaultValue={filters.from} className="profile-form-input" /></label>
      <label className="profile-form-field"><span>Até</span><input type="date" name="to" defaultValue={filters.to} className="profile-form-input" /></label>
      <label className="profile-form-field"><span>Situação</span><select name="status" defaultValue={filters.status ?? ''} className="profile-form-input"><option value="">Todas</option>{Object.entries(statuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      <label className="profile-form-field"><span>Fornecedor</span><select name="supplierId" defaultValue={filters.supplierId ?? ''} className="profile-form-input"><option value="">Todos</option>{suppliers.map((supplier: any) => <option key={supplier.id} value={supplier.id}>{supplier.nome}</option>)}</select></label>
      <button type="submit" className="profile-form-btn profile-form-btn-secondary">Aplicar filtros</button><Link href="/admin/biblioteca/aquisicoes/relatorio" className="profile-form-btn profile-form-btn-secondary">Limpar</Link>
    </form></section>
    <section className="area-section"><h2>Resumo do período</h2><div className="module-grid"><article className="admin-card"><p className="text-xs-muted">Pedidos</p><strong className="admin-page-title">{rows.length}</strong></article><article className="admin-card"><p className="text-xs-muted">Unidades solicitadas</p><strong className="admin-page-title">{totalRequested}</strong></article><article className="admin-card"><p className="text-xs-muted">Unidades recebidas</p><strong className="admin-page-title">{totalReceived}</strong></article><article className="admin-card"><p className="text-xs-muted">Estimativa completa ({completeEstimates} pedidos)</p><strong className="admin-page-title">{money(totalEstimated)}</strong></article></div></section>
    <section className="area-section"><h2>Pedidos encontrados</h2>{!rows.length ? <p className="text-sm-muted">Nenhum pedido corresponde aos filtros.</p> : <div className="table-surface"><table className="admin-table"><thead><tr><th>Pedido</th><th>Fornecedor</th><th>Criação</th><th>Situação</th><th>Solicitadas</th><th>Recebidas</th><th>Estimativa</th></tr></thead><tbody>{rows.map((row: any) => <tr key={row.id}><td><Link href={`/admin/biblioteca/aquisicoes#${row.id}`}>{row.numero}</Link></td><td>{row.supplierName}</td><td>{new Date(row.criado_em).toLocaleDateString('pt-BR')}</td><td>{statuses[row.status] ?? row.status}</td><td>{row.requested}</td><td>{row.received}</td><td>{row.total === null ? '—' : money(row.total)}</td></tr>)}</tbody></table></div>}</section>
    <p className="text-sm-muted">A estimativa usa preços unitários registrados multiplicados pelas quantidades e soma o frete selecionado, quando houver. Pedidos com algum preço ausente aparecem sem estimativa e ficam fora da soma. O relatório não cria lançamentos financeiros.</p>
  </div>;
}
