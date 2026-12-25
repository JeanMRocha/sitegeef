import Link from 'next/link';
import { getBibliotecaRelatorio, getBibliotecaRelatorioAgregado, getBibliotecaRelatorioAssociacao, getBibliotecaRelatorioAquisicoes, getBibliotecaRelatorioFinanceiro, getBibliotecaRelatorioInventario, getBibliotecaRelatorioSeriados, getBibliotecaRelatorioTendencia } from '../actions';
import { getCatalogReferences } from '../cadastros/actions';
import { bibliotecaReportDatasets, bibliotecaReportMetrics, parseBibliotecaReportDatasets, parseBibliotecaReportMetrics } from '@/lib/biblioteca/report-datasets';
import { calculateBibliotecaReportFormulas, parseBibliotecaReportFormulas } from '@/lib/biblioteca/report-formulas';
import { bibliotecaReportBreakdowns, parseBibliotecaReportBreakdown } from '@/lib/biblioteca/report-breakdowns';

export const metadata = { title: 'Relatórios da Biblioteca GEEF' };

type LoanRow = {
  id: string;
  prazo_devolucao: string;
  pessoas?: { nome?: string | null } | null;
  exemplares?: { codigo?: string | null; obra?: { titulo?: string | null } | null } | null;
};

function Metric({ label, value }: { label: string; value: number | string }) {
  return <article className="admin-card"><p className="text-xs-muted">{label}</p><strong className="admin-page-title">{value}</strong></article>;
}

function LoansTable({ loans, empty, label }: { loans: LoanRow[]; empty: string; label: string }) {
  if (!loans.length) return <p className="text-sm-muted">{empty}</p>;
  return (
    <>
      <div className="table-surface library-report-table-wrap" role="region" aria-label={`${label}, tabela com rolagem horizontal`} tabIndex={0}>
        <table className="admin-table">
          <thead><tr><th>Obra</th><th>Exemplar</th><th>Leitor</th><th>Prazo</th><th>Ação</th></tr></thead>
          <tbody>{loans.map((loan) => (
            <tr key={loan.id}>
              <td>{loan.exemplares?.obra?.titulo ?? '—'}</td>
              <td>{loan.exemplares?.codigo ?? '—'}</td>
              <td>{loan.pessoas?.nome ?? '—'}</td>
              <td>{new Date(`${loan.prazo_devolucao}T00:00:00`).toLocaleDateString('pt-BR')}</td>
              <td><Link href={`/admin/biblioteca/emprestimos/${loan.id}`} className="profile-form-btn profile-form-btn-secondary">Abrir</Link></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <p className="library-report-scroll-hint text-sm-muted">Deslize horizontalmente para consultar todas as colunas.</p>
    </>
  );
}

export default async function BibliotecaRelatoriosPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string; locationId?: string; subjectId?: string; datasets?: string | string[]; metrics?: string | string[]; formulas?: string; formulaName?: string; formulaExpression?: string; breakdown?: string }> }) {
  const period = await searchParams;
  const datasets = parseBibliotecaReportDatasets(period.datasets);
  const metrics = parseBibliotecaReportMetrics(period.metrics);
  const breakdown = parseBibliotecaReportBreakdown(period.breakdown);
  const [report, references, aggregatedRows, trendRows, associationRows, inventoryRows, serialRows, acquisitionRows] = await Promise.all([
    getBibliotecaRelatorio(period),
    getCatalogReferences(),
    getBibliotecaRelatorioAgregado(breakdown, period),
    datasets.includes('tendencias') ? getBibliotecaRelatorioTendencia(period) : Promise.resolve([]),
    datasets.includes('associacao') ? getBibliotecaRelatorioAssociacao(period) : Promise.resolve([]),
    datasets.includes('inventario') ? getBibliotecaRelatorioInventario(period) : Promise.resolve([]),
    datasets.includes('seriados') ? getBibliotecaRelatorioSeriados(period) : Promise.resolve([]),
    datasets.includes('aquisicoes') ? getBibliotecaRelatorioAquisicoes(period) : Promise.resolve([]),
  ]);
  const financialSummary = datasets.includes('financeiro') ? await getBibliotecaRelatorioFinanceiro(period) : null;
  let formulas = parseBibliotecaReportFormulas(period.formulas);
  const formulaName = period.formulaName?.trim() ?? '';
  const formulaExpression = period.formulaExpression?.trim() ?? '';
  let formulaError = '';
  if (formulaName && formulaExpression && !formulas.some((item) => item.nome === formulaName && item.expressao === formulaExpression)) {
    const nextFormulas = parseBibliotecaReportFormulas([...formulas, { nome: formulaName, expressao: formulaExpression }]);
    if (nextFormulas.length === formulas.length) formulaError = 'A fórmula não foi aceita. Verifique a sintaxe, as métricas e o limite de cinco fórmulas.';
    formulas = nextFormulas;
  }
  const metricValues = Object.fromEntries(bibliotecaReportMetrics.map(({ id }) => [id, report[id]]));
  const formulaResults = calculateBibliotecaReportFormulas(formulas, metricValues);
  const formulasParam = JSON.stringify(formulas);
  const printParams = new URLSearchParams();
  for (const key of ['from', 'to', 'locationId', 'subjectId'] as const) {
    if (period[key]) printParams.set(key, period[key]!);
  }
  if (period.datasets) printParams.set('datasets', Array.isArray(period.datasets) ? period.datasets.join(',') : period.datasets);
  if (period.metrics !== undefined) printParams.set('metrics', metrics.join(','));
  if (formulas.length) printParams.set('formulas', formulasParam);
  if (breakdown) printParams.set('breakdown', breakdown);
  const printHref = `/admin/biblioteca/relatorios/imprimir${printParams.size ? `?${printParams.toString()}` : ''}`;
  const pdfHref = `/api/admin/biblioteca/relatorios/pdf${printParams.size ? `?${printParams.toString()}` : ''}`;
  const savedParams = new URLSearchParams(printParams);
  const savedReportsHref = `/admin/biblioteca/relatorios/salvos${savedParams.size ? `?${savedParams.toString()}` : ''}`;
  const openLoans = report.emprestimosAbertos as LoanRow[];
  const overdueLoans = report.emprestimosAtrasados as LoanRow[];
  const circulationListHref = (status: 'atrasados' | 'abertos') => {
    const query = new URLSearchParams({ status });
    for (const key of ['from', 'to', 'locationId', 'subjectId'] as const) {
      if (period[key]) query.set(key, period[key]!);
    }
    return `/admin/biblioteca/relatorios/emprestimos?${query}`;
  };
  return (
    <div className="area-page">
      <div className="admin-page-header">
        <div><h1 className="admin-page-title">Relatórios da Biblioteca</h1><p className="admin-page-subtitle">Situação do acervo e circulação · atualizado a cada minuto</p></div>
        <div className="module-grid align-start">
          <form action="/api/admin/biblioteca/relatorios" method="get"><input type="hidden" name="from" value={period.from ?? ''} /><input type="hidden" name="to" value={period.to ?? ''} /><input type="hidden" name="locationId" value={period.locationId ?? ''} /><input type="hidden" name="subjectId" value={period.subjectId ?? ''} /><input type="hidden" name="datasets" value={datasets.join(',')} /><input type="hidden" name="metrics" value={metrics.join(',')} /><input type="hidden" name="formulas" value={formulasParam} /><input type="hidden" name="breakdown" value={breakdown ?? ''} /><button type="submit" className="profile-form-btn profile-form-btn-primary">Exportar CSV</button></form>
          <a href={pdfHref} className="profile-form-btn profile-form-btn-primary">Baixar PDF</a>
          <Link href={printHref} className="profile-form-btn profile-form-btn-secondary">Versão para impressão</Link>
          <Link href={savedReportsHref} className="profile-form-btn profile-form-btn-secondary">Relatórios salvos</Link>
          <Link href="/admin/biblioteca" className="profile-form-btn profile-form-btn-secondary">Voltar à Biblioteca</Link>
        </div>
      </div>
      <section className="area-section"><h2>Definir relatório e filtros</h2><form method="get" className="module-grid align-start"><label className="profile-form-field"><span>Início do período</span><input type="date" name="from" defaultValue={period.from} className="profile-form-input" /></label><label className="profile-form-field"><span>Fim do período</span><input type="date" name="to" defaultValue={period.to} className="profile-form-input" /></label><label className="profile-form-field"><span>Localização</span><select name="locationId" defaultValue={period.locationId ?? ''} className="profile-form-input"><option value="">Todas</option>{references.localizacoes.filter((item) => item.ativo || item.id === period.locationId).map((item) => <option key={item.id} value={item.id}>{item.nome}{item.ativo ? '' : ' (inativa)'}</option>)}</select></label><label className="profile-form-field"><span>Assunto / categoria</span><select name="subjectId" defaultValue={period.subjectId ?? ''} className="profile-form-input"><option value="">Todas</option>{references.assuntos.filter((item) => item.ativo || item.id === period.subjectId).map((item) => <option key={item.id} value={item.id}>{item.nome}{item.ativo ? '' : ' (inativo)'}</option>)}</select></label><label className="profile-form-field"><span>Agregar por</span><select name="breakdown" defaultValue={breakdown ?? ''} className="profile-form-input"><option value="">Sem agregação</option>{bibliotecaReportBreakdowns.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}</select></label><input type="hidden" name="formulas" value={formulasParam} /><fieldset className="profile-form-field"><legend>Conjuntos do relatório</legend>{bibliotecaReportDatasets.map(({ id, label }) => <label key={id} className="form-check-label"><input type="checkbox" name="datasets" value={id} defaultChecked={datasets.includes(id)} /> {label}</label>)}</fieldset><fieldset className="profile-form-field"><legend>Métricas</legend><input type="hidden" name="metrics" value="" />{bibliotecaReportMetrics.map(({ id, label }) => <label key={id} className="form-check-label"><input type="checkbox" name="metrics" value={id} defaultChecked={metrics.includes(id)} /> {label}</label>)}</fieldset><button type="submit" className="profile-form-btn profile-form-btn-secondary">Aplicar composição e filtros</button><Link href="/admin/biblioteca/relatorios" className="profile-form-btn profile-form-btn-secondary">Limpar tudo</Link></form><p className="text-sm-muted">O período acompanha a data própria de cada operação: retirada, criação de multa ou início de inventário. Assunto filtra obras, exemplares e circulação; localização filtra exemplares e circulação. Reservas, associações e multas são totais atuais. O conjunto de associação usa estado e vigência auditados na data da retirada; valores anteriores ao marco de auditoria aparecem como histórico indisponível.</p></section>
      {breakdown && <section className="area-section"><h2>Agregação: {bibliotecaReportBreakdowns.find((item) => item.id === breakdown)?.label}</h2>{aggregatedRows.length ? <div className="table-surface"><table className="admin-table"><thead><tr><th>Grupo</th><th>Obras</th><th>Exemplares</th></tr></thead><tbody>{aggregatedRows.map((row) => <tr key={row.label}><td>{row.label}</td><td>{row.obras}</td><td>{row.exemplares}</td></tr>)}</tbody></table></div> : <p className="text-sm-muted">Nenhum registro corresponde aos filtros selecionados.</p>}</section>}
      {datasets.includes('tendencias') && <section className="area-section"><h2>Tendências mensais de circulação</h2><p className="text-sm-muted">Retiradas e devoluções são agrupadas pelo mês em que cada operação ocorreu. Sem datas informadas, são exibidos os últimos 12 meses.</p>{trendRows.length ? <div className="table-surface"><table className="admin-table"><thead><tr><th>Mês</th><th>Empréstimos</th><th>Devoluções</th></tr></thead><tbody>{trendRows.map((row) => <tr key={row.mes}><td>{new Date(`${row.mes}T00:00:00Z`).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' })}</td><td>{row.emprestimos}</td><td>{row.devolucoes}</td></tr>)}</tbody></table></div> : <p className="text-sm-muted">Nenhum mês no período informado.</p>}</section>}
      <section className="area-section"><h2>Fórmulas personalizadas</h2><p className="text-sm-muted">Use identificadores das métricas listadas abaixo com +, -, * ou / e parênteses. Limite de cinco fórmulas, 50 caracteres no nome e 200 na expressão.</p><form method="get" className="module-grid align-start">{(['from', 'to', 'locationId', 'subjectId'] as const).map((key) => <input key={key} type="hidden" name={key} value={period[key] ?? ''} />)}<input type="hidden" name="datasets" value={datasets.join(',')} /><input type="hidden" name="metrics" value={metrics.join(',')} /><input type="hidden" name="formulas" value={formulasParam} /><input type="hidden" name="breakdown" value={breakdown ?? ''} /><label className="profile-form-field"><span>Nome</span><input name="formulaName" maxLength={50} minLength={2} className="profile-form-input" required /></label><label className="profile-form-field"><span>Expressão</span><input name="formulaExpression" maxLength={200} className="profile-form-input" placeholder="(exemplaresDisponiveis / exemplaresTotal) * 100" required /></label><button type="submit" className="profile-form-btn profile-form-btn-secondary">Adicionar fórmula</button></form>{formulaError && <p role="alert" className="text-sm-muted">{formulaError}</p>}{formulaResults.length > 0 && <div className="module-grid">{formulaResults.map((formula) => <Metric key={`${formula.nome}:${formula.expressao}`} label={`${formula.nome} · ${formula.expressao}`} value={formula.valor ?? '—'} />)}</div>}{formulas.length > 0 && <p className="text-sm-muted">As fórmulas atuais são levadas para impressão e exportação CSV.</p>}</section>
      {datasets.includes('acervo') && <section className="area-section"><h2>Acervo e circulação — resultados filtrados</h2><div className="module-grid">
        {bibliotecaReportMetrics.filter((metric) => metric.dataset === 'acervo' && metrics.includes(metric.id)).map((metric) => <Metric key={metric.id} label={metric.label} value={report[metric.id]} />)}
      </div></section>}
      {datasets.includes('gerais') && <section className="area-section"><h2>Indicadores gerais atuais</h2><div className="module-grid">
        {bibliotecaReportMetrics.filter((metric) => metric.dataset === 'gerais' && metrics.includes(metric.id)).map((metric) => <Metric key={metric.id} label={metric.label} value={report[metric.id]} />)}
      </div><p className="text-sm-muted">Estes totais abrangem toda a Biblioteca e não são afetados pelos filtros de localização, assunto ou período.</p></section>}
      {financialSummary && <section className="area-section"><h2>Financeiro da circulação</h2><div className="module-grid">
        <Metric label="Multas geradas no período" value={financialSummary.multasGeradas} />
        <Metric label="Valor das multas geradas" value={new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(financialSummary.valorMultasGeradas)} />
        <Metric label="Multas pendentes dessas gerações" value={financialSummary.multasPendentes} />
        <Metric label="Valor pendente" value={new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(financialSummary.valorMultasPendentes)} />
        <Metric label="Recebimentos lançados no período" value={financialSummary.recebimentos} />
        <Metric label="Valor recebido no período" value={new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(financialSummary.valorRecebido)} />
      </div><p className="text-sm-muted">A geração e a pendência seguem a data de criação da multa; recebimentos seguem a data do lançamento no razão. Localização e assunto restringem ambos pelo empréstimo de origem. O valor recebido considera somente lançamentos conciliados com a multa.</p></section>}
      {datasets.includes('inventario') && <section className="area-section"><h2>Inventário do acervo</h2>
        {inventoryRows.length ? <div className="table-surface library-report-table-wrap" role="region" aria-label="Resumo do inventário, tabela com rolagem horizontal" tabIndex={0}><table className="admin-table"><thead><tr><th>Estado</th><th>Sessões</th><th>Exemplares esperados</th><th>Localizados</th><th>Não localizados</th><th>Extras</th><th>Pendentes</th></tr></thead><tbody>{inventoryRows.map((row) => <tr key={row.estado}><td>{row.estado === 'em_andamento' ? 'Em andamento' : row.estado === 'concluido' ? 'Concluído' : 'Cancelado'}</td><td>{row.sessoes}</td><td>{row.exemplares_esperados}</td><td>{row.localizados}</td><td>{row.nao_localizados}</td><td>{row.extras}</td><td>{row.pendentes}</td></tr>)}</tbody></table></div> : <p className="text-sm-muted">Nenhuma sessão de inventário para os filtros selecionados.</p>}
        <p className="text-sm-muted">Localização e assunto selecionam sessões pelo escopo gravado ao iniciar o inventário. Uma ausência não altera a situação nem remove exemplares.</p>
      </section>}
      {datasets.includes('seriados') && <section className="area-section"><h2>Assinaturas e fascículos</h2>
        {serialRows.length ? <div className="table-surface library-report-table-wrap" role="region" aria-label="Resumo de periódicos, tabela com rolagem horizontal" tabIndex={0}><table className="admin-table"><thead><tr><th>Fornecedor</th><th>Assinaturas</th><th>Esperados</th><th>Recebidos</th><th>Pendentes</th><th>Atrasados</th><th>Recebimento (%)</th><th>Atraso médio (dias)</th><th>Atraso mediano (dias)</th></tr></thead><tbody>{serialRows.map((row) => <tr key={row.fornecedor}><td>{row.fornecedor}</td><td>{row.assinaturas}</td><td>{row.fasciculos_esperados}</td><td>{row.recebidos}</td><td>{row.pendentes}</td><td>{row.atrasados}</td><td>{row.taxa_recebimento.toFixed(1)}</td><td>{row.atraso_medio_dias ?? '—'}</td><td>{row.atraso_mediano_dias ?? '—'}</td></tr>)}</tbody></table></div> : <p className="text-sm-muted">Nenhum fascículo corresponde ao período selecionado.</p>}
        <p className="text-sm-muted">O período considera a data prevista. O relatório apresenta somente totais operacionais e fornecedor, sem custos ou dados pessoais.</p>
      </section>}
      {datasets.includes('aquisicoes') && <section className="area-section"><h2>Aquisições — resumo operacional</h2>
        {acquisitionRows.length ? <div className="table-surface library-report-table-wrap" role="region" aria-label="Resumo operacional de aquisições, tabela com rolagem horizontal" tabIndex={0}><table className="admin-table"><thead><tr><th>Situação</th><th>Pedidos</th><th>Linhas de pedido</th><th>Quantidade solicitada</th><th>Quantidade recebida</th></tr></thead><tbody>{acquisitionRows.map((row) => <tr key={row.status}><td>{row.status}</td><td>{row.pedidos}</td><td>{row.itens}</td><td>{row.quantidade_solicitada}</td><td>{row.quantidade_recebida}</td></tr>)}</tbody></table></div> : <p className="text-sm-muted">Nenhum pedido corresponde ao período selecionado.</p>}
        <p className="text-sm-muted">O período usa a data de criação do pedido. Esta visão omite fornecedor, preços, valores, orçamento e dados pessoais.</p>
      </section>}
      {datasets.includes('atrasados') && <section className="area-section">
        <div className="admin-page-header"><h2>Empréstimos atrasados</h2><Link className="profile-form-btn profile-form-btn-secondary" href={circulationListHref('atrasados')}>Ver lista completa</Link></div>
        <LoansTable loans={overdueLoans} empty="Não há empréstimos atrasados." label="Empréstimos atrasados" />
      </section>}
      {datasets.includes('associacao') && <section className="area-section">
        <h2>Circulação conforme estado da associação</h2>
        <p className="text-sm-muted">Classifica cada empréstimo pelo último estado e vigência auditados até a data da retirada. Para movimentos anteriores à ativação dessa trilha, a situação histórica aparece como indisponível. O relatório não substitui a regra de elegibilidade.</p>
        <div className="table-surface"><table className="admin-table"><thead><tr><th>Vínculo na retirada</th><th>Empréstimos</th><th>Pessoas</th><th>Devolvidos</th><th>Em aberto</th><th>Atrasados</th></tr></thead><tbody>{associationRows.map((row) => <tr key={row.grupo}><td>{row.grupo}</td><td>{row.emprestimos}</td><td>{row.pessoas}</td><td>{row.devolvidos}</td><td>{row.em_aberto}</td><td>{row.atrasados}</td></tr>)}</tbody></table></div>
      </section>}
      {datasets.includes('abertos') && <section className="area-section">
        <div className="admin-page-header"><h2>Empréstimos em aberto</h2><Link className="profile-form-btn profile-form-btn-secondary" href={circulationListHref('abertos')}>Ver lista completa</Link></div>
        <LoansTable loans={openLoans} empty="Não há empréstimos em aberto." label="Empréstimos em aberto" />
      </section>}
    </div>
  );
}
