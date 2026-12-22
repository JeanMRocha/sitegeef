import Link from 'next/link';
import { cancelSerialIssue, closeSerialSubscription, createSerialSubscription, generateSerialIssues, getSeriados, receiveSerialIssue, updateSerialSubscription } from './actions';
import { checkModuleAccess } from '@/lib/auth/permissions';
import { buildSerialIssuePageHref, getSerialIssuePageCount } from '@/lib/biblioteca/serial-issue-pagination';

export const metadata = { title: 'Periódicos e fascículos - Biblioteca GEEF' };

type Work = { livro_id: string; titulo: string };
type CatalogTitle = { titulo: string } | Array<{ titulo: string }> | null;
type Subscription = {
  id: string;
  livro_id: string;
  fornecedor: string | null;
  fornecedor_id: string | null;
  periodicidade: string;
  intervalo: number;
  fim_em: string | null;
  proximo_fasciculo_em: string;
  ativo: boolean;
  catalogo_livros: CatalogTitle;
};
type Issue = {
  id: string;
  assinatura_id: string;
  previsto_para: string;
  volume: string | null;
  numero: string | null;
  situacao: 'previsto' | 'recebido' | 'cancelado';
  recebido_em: string | null;
  exemplar_id: string | null;
};
type SerialEvent = { id: string; acao: 'assinatura_encerrada' | 'assinatura_atualizada' | 'fasciculo_cancelado'; motivo: string; realizado_em: string };
type SerialReport = { assinatura_id: string; titulo: string; fornecedor: string | null; ativa: boolean; previstos: number; atrasados: number; recebidos: number; cancelados: number; ultimo_recebimento: string | null };
type SupplierPerformance = { fornecedor: string; assinaturas: number; fasciculos_esperados: number; recebidos: number; pendentes: number; atrasados: number; taxa_recebimento: number; atraso_medio_dias: number | null; atraso_mediano_dias: number | null };
type SupplierReference = { id: string; nome: string; ativo: boolean };

function getTitle(title: CatalogTitle) {
  return Array.isArray(title) ? title[0]?.titulo : title?.titulo;
}

export default async function SeriadosPage({ searchParams }: { searchParams: Promise<{ inicio?: string; fim?: string; fasciculos?: string; situacao_fasciculo?: string; assinatura?: string }> }) {
  const params = await searchParams;
  const requestedIssuePage = Number(params.fasciculos || 1);
  const [result, canOperate] = await Promise.all([
    getSeriados({ start: params.inicio, end: params.fim }, requestedIssuePage, { status: params.situacao_fasciculo, subscriptionId: params.assinatura }),
    checkModuleAccess('pode_biblioteca_operar', ['bibliotecario']),
  ]);
  const subscriptions = result.subscriptions as unknown as Subscription[];
  const issues = result.issues as unknown as Issue[];
  const issueTotalPages = getSerialIssuePageCount(result.issueTotal);
  const works = result.works as Work[];
  const events = result.events as SerialEvent[];
  const report = result.report as SerialReport[];
  const suppliers = result.suppliers as SupplierPerformance[];
  const supplierCatalog = result.supplierCatalog as SupplierReference[];
  const frequencies = result.frequencies;
  const frequencyLabels = Object.fromEntries(frequencies.map((frequency) => [frequency.codigo, frequency.nome])) as Record<string, string>;

  return (
    <div className="area-page">
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Periódicos e fascículos</h1>
          <p className="admin-page-subtitle">Assinaturas, previsões de fascículos e recebimento com inclusão no acervo.</p>
        </div>
        <div className="module-grid align-start"><Link href="/admin/biblioteca/seriados/frequencias" className="profile-form-btn profile-form-btn-secondary">Periodicidades</Link><Link href="/admin/biblioteca" className="profile-form-btn profile-form-btn-secondary">Voltar ao acervo</Link></div>
      </div>

      {canOperate && <section className="area-section">
        <h2>Nova assinatura</h2>
        <div className="table-surface">
          <form action={createSerialSubscription} className="module-grid align-start">
            <label className="profile-form-field">
              <span>Título periódico cadastrado</span>
              <select className="profile-form-input" name="livro_id" required defaultValue="">
                <option value="" disabled>Selecione uma obra</option>
                {works.map((work) => <option key={work.livro_id} value={work.livro_id}>{work.titulo}</option>)}
              </select>
            </label>
            <label className="profile-form-field"><span>Primeiro fascículo previsto</span><input className="profile-form-input" type="date" name="inicio_em" required /></label>
            <label className="profile-form-field">
              <span>Periodicidade</span>
              <select className="profile-form-input" name="periodicidade" defaultValue="mensal">
                {frequencies.filter((frequency) => frequency.ativo).map((frequency) => <option key={frequency.codigo} value={frequency.codigo}>{frequency.nome}</option>)}
              </select>
            </label>
            <label className="profile-form-field"><span>Intervalo</span><input className="profile-form-input" type="number" name="intervalo" min="1" max="24" defaultValue="1" required /></label>
            <label className="profile-form-field"><span>Fornecedor (opcional)</span><select className="profile-form-input" name="fornecedor_id"><option value="">— Não informado —</option>{supplierCatalog.filter((supplier) => supplier.ativo).map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.nome}</option>)}</select></label>
            <label className="profile-form-field"><span>Fim da assinatura (opcional)</span><input className="profile-form-input" type="date" name="fim_em" /></label>
            <label className="profile-form-field"><span>Observação</span><input className="profile-form-input" name="observacao" maxLength={500} /></label>
            <div><button className="profile-form-btn profile-form-btn-primary" type="submit">Criar assinatura e previsões</button></div>
          </form>
        </div>
      </section>}

      <section className="area-section">
        <h2>Pontualidade por fornecedor</h2>
        <p className="admin-page-subtitle">A taxa considera fascículos recebidos sobre os esperados; cancelados ficam fora do cálculo. Atraso médio e mediano consideram apenas recebimentos fora da data prevista.</p>
        <form method="get" className="module-grid align-start table-surface">
          <label className="profile-form-field"><span>Início do período</span><input className="profile-form-input" type="date" name="inicio" defaultValue={params.inicio || ''} /></label>
          <label className="profile-form-field"><span>Fim do período</span><input className="profile-form-input" type="date" name="fim" defaultValue={params.fim || ''} /></label>
          <div><button className="profile-form-btn profile-form-btn-primary" type="submit">Filtrar pontualidade</button>{params.inicio || params.fim ? <Link className="profile-form-btn profile-form-btn-secondary" href="/admin/biblioteca/seriados">Limpar</Link> : null}<Link className="profile-form-btn profile-form-btn-secondary" href={`/api/admin/biblioteca/seriados/desempenho${params.inicio || params.fim ? `?${new URLSearchParams({ ...(params.inicio ? { inicio: params.inicio } : {}), ...(params.fim ? { fim: params.fim } : {}) })}` : ''}`}>Exportar CSV</Link></div>
        </form>
        <div className="table-surface">
          {suppliers.length ? <table className="admin-table"><thead><tr><th>Fornecedor</th><th>Assinaturas</th><th>Esperados</th><th>Recebidos</th><th>Pendentes</th><th>Atrasados</th><th>Taxa recebida</th><th>Atraso médio</th><th>Atraso mediano</th></tr></thead><tbody>{suppliers.map((item) => <tr key={item.fornecedor}><td>{item.fornecedor}</td><td>{item.assinaturas}</td><td>{item.fasciculos_esperados}</td><td>{item.recebidos}</td><td>{item.pendentes}</td><td>{item.atrasados}</td><td>{Number(item.taxa_recebimento).toLocaleString('pt-BR')}%</td><td>{item.atraso_medio_dias === null ? '—' : `${Number(item.atraso_medio_dias).toLocaleString('pt-BR')} dias`}</td><td>{item.atraso_mediano_dias === null ? '—' : `${Number(item.atraso_mediano_dias).toLocaleString('pt-BR')} dias`}</td></tr>)}</tbody></table> : <p className="area-empty">Sem fascículos para calcular desempenho.</p>}
        </div>
      </section>

      <section className="area-section">
        <h2>Acompanhamento das assinaturas</h2>
        <div className="module-grid">
          <article className="admin-card"><p>Fascículos previstos</p><strong className="admin-page-title">{report.reduce((total, item) => total + Number(item.previstos), 0)}</strong></article>
          <article className="admin-card"><p>Em atraso</p><strong className="admin-page-title">{report.reduce((total, item) => total + Number(item.atrasados), 0)}</strong></article>
          <article className="admin-card"><p>Recebidos</p><strong className="admin-page-title">{report.reduce((total, item) => total + Number(item.recebidos), 0)}</strong></article>
          <article className="admin-card"><p>Cancelados</p><strong className="admin-page-title">{report.reduce((total, item) => total + Number(item.cancelados), 0)}</strong></article>
        </div>
        <div className="table-surface"><table className="admin-table"><thead><tr><th>Periódico</th><th>Status</th><th>Previstos</th><th>Atrasados</th><th>Recebidos</th><th>Cancelados</th><th>Último recebimento</th></tr></thead><tbody>{report.map((item) => <tr key={item.assinatura_id}><td>{item.titulo}</td><td>{item.ativa ? 'Ativa' : 'Encerrada'}</td><td>{item.previstos}</td><td>{item.atrasados}</td><td>{item.recebidos}</td><td>{item.cancelados}</td><td>{item.ultimo_recebimento ? new Date(item.ultimo_recebimento).toLocaleDateString('pt-BR') : '—'}</td></tr>)}</tbody></table></div>
      </section>

      <section className="area-section">
        <h2>Assinaturas</h2>
        <div className="table-surface">
          {subscriptions.length ? (
            <table className="admin-table">
              <thead><tr><th>Periódico</th><th>Periodicidade</th><th>Fornecedor</th><th>Próxima previsão</th><th>Estado</th><th>Ação</th></tr></thead>
              <tbody>
                {subscriptions.map((subscription) => (
                  <tr key={subscription.id}>
                    <td><strong>{getTitle(subscription.catalogo_livros) || 'Obra indisponível'}</strong></td>
                    <td>{subscription.intervalo > 1 ? `A cada ${subscription.intervalo} ` : ''}{frequencyLabels[subscription.periodicidade]?.toLowerCase()}</td>
                    <td>{subscription.fornecedor || '—'}</td>
                    <td>{subscription.proximo_fasciculo_em}</td>
                    <td>{subscription.ativo ? 'Ativa' : 'Encerrada'}</td>
                    <td>
                      {subscription.ativo && canOperate ? <><form action={async () => { 'use server'; await generateSerialIssues(subscription.id); }}>
                        <button className="profile-form-btn profile-form-btn-secondary" type="submit">Gerar previsões</button>
                      </form><form action={async (formData: FormData) => { 'use server'; await closeSerialSubscription(subscription.id, formData); }} className="module-grid align-start">
                        <input className="profile-form-input" name="motivo" placeholder="Motivo para encerrar" required minLength={3} maxLength={500} />
                        <button className="profile-form-btn profile-form-btn-secondary" type="submit">Encerrar assinatura</button>
                      </form><details><summary>Editar dados da assinatura</summary><form action={async (formData: FormData) => { 'use server'; await updateSerialSubscription(subscription.id, formData); }} className="module-grid align-start">
                        <label className="profile-form-field"><span>Fornecedor</span><select className="profile-form-input" name="fornecedor_id" defaultValue={subscription.fornecedor_id ?? ''}><option value="">— Não informado —</option>{supplierCatalog.filter((supplier) => supplier.ativo || supplier.id === subscription.fornecedor_id).map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.nome}{supplier.ativo ? '' : ' (inativo)'}</option>)}</select></label>
                        <label className="profile-form-field"><span>Fim</span><input className="profile-form-input" type="date" name="fim_em" defaultValue={subscription.fim_em || ''} /></label>
                        <label className="profile-form-field"><span>Periodicidade</span><select className="profile-form-input" name="periodicidade" defaultValue={subscription.periodicidade}>{frequencies.filter((frequency) => frequency.ativo || frequency.codigo === subscription.periodicidade).map((frequency) => <option key={frequency.codigo} value={frequency.codigo}>{frequency.nome}</option>)}</select></label>
                        <label className="profile-form-field"><span>Intervalo</span><input className="profile-form-input" type="number" name="intervalo" min="1" max="24" defaultValue={subscription.intervalo} required /></label>
                        <input className="profile-form-input" name="motivo" placeholder="Motivo da alteração" minLength={3} maxLength={500} required />
                        <button className="profile-form-btn profile-form-btn-secondary" type="submit">Salvar alteração</button>
                      </form></details></> : subscription.ativo ? 'Operação disponível para bibliotecários' : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <p className="area-empty">Nenhuma assinatura cadastrada.</p>}
        </div>
      </section>

      <section className="area-section">
        <h2>Fascículos previstos e recebidos</h2>
        <p className="text-sm-muted">{result.issueTotal} fascículo(s) · página {result.issuePage} de {issueTotalPages}</p>
        <form method="get" className="module-grid align-start table-surface">
          {params.inicio && <input type="hidden" name="inicio" value={params.inicio} />}
          {params.fim && <input type="hidden" name="fim" value={params.fim} />}
          <input type="hidden" name="fasciculos" value="1" />
          <label className="profile-form-field"><span>Situação do fascículo</span><select className="profile-form-input" name="situacao_fasciculo" defaultValue={result.issueStatus}>
            <option value="todas">Todas as situações</option>
            <option value="previstos">Previstos</option>
            <option value="atrasados">Atrasados</option>
            <option value="recebidos">Recebidos</option>
            <option value="cancelados">Cancelados</option>
          </select></label>
          <label className="profile-form-field"><span>Assinatura</span><select className="profile-form-input" name="assinatura" defaultValue={result.issueSubscriptionId ?? ''}>
            <option value="">Todas as assinaturas</option>
            {subscriptions.map((subscription) => <option key={subscription.id} value={subscription.id}>{getTitle(subscription.catalogo_livros) || 'Obra indisponível'}{subscription.ativo ? '' : ' (encerrada)'}</option>)}
          </select></label>
          <div><button className="profile-form-btn profile-form-btn-primary" type="submit">Filtrar fascículos</button></div>
        </form>
        <div className="table-surface">
          {issues.length ? (
            <table className="admin-table">
              <thead><tr><th>Previsão</th><th>Periódico</th><th>Volume / número</th><th>Situação</th><th>Receber</th></tr></thead>
              <tbody>
                {issues.map((issue) => {
                  const subscription = subscriptions.find((item) => item.id === issue.assinatura_id);
                  return (
                    <tr key={issue.id}>
                      <td>{issue.previsto_para}</td>
                      <td>{getTitle(subscription?.catalogo_livros ?? null) || '—'}</td>
                      <td>{issue.volume || '—'} / {issue.numero || '—'}</td>
                      <td>{issue.situacao === 'recebido' ? `Recebido${issue.recebido_em ? ` em ${new Date(issue.recebido_em).toLocaleDateString('pt-BR')}` : ''}` : issue.situacao === 'cancelado' ? 'Cancelado' : 'Previsto'}</td>
                      <td>
                        {issue.situacao === 'previsto' && canOperate ? (
                          <div className="module-grid align-start">
                          <form action={async (formData: FormData) => { 'use server'; await receiveSerialIssue(issue.id, formData); }} className="module-grid align-start">
                            <input className="profile-form-input" name="codigo" placeholder="Código único do exemplar" required maxLength={120} />
                            <input className="profile-form-input" name="volume" placeholder="Volume" maxLength={40} />
                            <input className="profile-form-input" name="numero" placeholder="Número" maxLength={40} />
                            <input className="profile-form-input" name="localizacao" placeholder="Localização" maxLength={160} />
                            <button className="profile-form-btn profile-form-btn-primary" type="submit">Receber e incluir exemplar</button>
                          </form>
                          <form action={async (formData: FormData) => { 'use server'; await cancelSerialIssue(issue.id, formData); }} className="module-grid align-start">
                            <input className="profile-form-input" name="motivo" placeholder="Motivo para cancelar" required minLength={3} maxLength={500} />
                            <button className="profile-form-btn profile-form-btn-secondary" type="submit">Cancelar previsão</button>
                          </form>
                          </div>
                        ) : issue.exemplar_id ? 'Exemplar incluído no acervo' : issue.situacao === 'previsto' ? 'Operação disponível para bibliotecários' : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : <p className="area-empty">Nenhum fascículo previsto. As previsões são geradas ao criar a assinatura e podem ser recalculadas.</p>}
        </div>
        {issueTotalPages > 1 && <nav className="page-pagination" aria-label="Paginação de fascículos">
          <Link aria-disabled={result.issuePage <= 1} href={buildSerialIssuePageHref(params, Math.max(1, result.issuePage - 1))} className="profile-form-btn profile-form-btn-secondary">Anterior</Link>
          <span className="page-pagination-label">Página {result.issuePage} de {issueTotalPages}</span>
          <Link aria-disabled={result.issuePage >= issueTotalPages} href={buildSerialIssuePageHref(params, Math.min(issueTotalPages, result.issuePage + 1))} className="profile-form-btn profile-form-btn-secondary">Próxima</Link>
        </nav>}
      </section>

      <section className="area-section">
        <h2>Histórico de alterações</h2>
        <div className="table-surface">
          {events.length ? <table className="admin-table"><thead><tr><th>Data</th><th>Ação</th><th>Motivo registrado</th></tr></thead><tbody>{events.map((event) => <tr key={event.id}><td>{new Date(event.realizado_em).toLocaleString('pt-BR')}</td><td>{event.acao === 'assinatura_encerrada' ? 'Assinatura encerrada' : event.acao === 'assinatura_atualizada' ? 'Assinatura atualizada' : 'Fascículo cancelado'}</td><td>{event.motivo}</td></tr>)}</tbody></table> : <p className="area-empty">Nenhuma alteração foi registrada.</p>}
        </div>
      </section>
    </div>
  );
}
