import Link from 'next/link';
import { redirect } from 'next/navigation';
import { deleteBibliotecaRelatorioSalvo, getBibliotecaRelatoriosSalvos, saveBibliotecaRelatorioSalvo } from '../../actions';
import { bibliotecaReportDatasets, bibliotecaReportMetrics, normalizeBibliotecaReportDatasets, normalizeBibliotecaReportMetrics, type BibliotecaReportDataset, type BibliotecaReportMetric } from '@/lib/biblioteca/report-datasets';
import { normalizeBibliotecaReportFormulas, parseBibliotecaReportFormulas } from '@/lib/biblioteca/report-formulas';
import { bibliotecaReportBreakdowns, parseBibliotecaReportBreakdown } from '@/lib/biblioteca/report-breakdowns';

export const metadata = { title: 'Relatórios salvos da Biblioteca GEEF' };

async function createReport(formData: FormData) {
  'use server';
  const filtros = {
    from: String(formData.get('from') || '') || undefined,
    to: String(formData.get('to') || '') || undefined,
    locationId: String(formData.get('locationId') || '') || undefined,
    subjectId: String(formData.get('subjectId') || '') || undefined,
    datasets: normalizeBibliotecaReportDatasets(formData.getAll('datasets')),
    metrics: normalizeBibliotecaReportMetrics(formData.getAll('metrics')),
    formulas: parseBibliotecaReportFormulas(String(formData.get('formulas') || '')),
    breakdown: parseBibliotecaReportBreakdown(String(formData.get('breakdown') || '')),
  };
  await saveBibliotecaRelatorioSalvo({ nome: String(formData.get('nome') || ''), filtros });
  redirect('/admin/biblioteca/relatorios/salvos');
}

async function removeReport(formData: FormData) {
  'use server';
  await deleteBibliotecaRelatorioSalvo(String(formData.get('id') || ''));
  redirect('/admin/biblioteca/relatorios/salvos');
}

function reportHref(filters: Record<string, unknown>) {
  const params = new URLSearchParams();
  for (const key of ['from', 'to', 'locationId', 'subjectId']) {
    const value = filters[key];
    if (typeof value === 'string' && value) params.set(key, value);
  }
  const datasets = filters.datasets as BibliotecaReportDataset[] | undefined;
  if (datasets?.length) params.set('datasets', datasets.join(','));
  const metrics = filters.metrics as BibliotecaReportMetric[] | undefined;
  if (metrics) params.set('metrics', metrics.join(','));
  if (Array.isArray(filters.formulas) && filters.formulas.length) params.set('formulas', JSON.stringify(normalizeBibliotecaReportFormulas(filters.formulas)));
  const breakdown = parseBibliotecaReportBreakdown(filters.breakdown);
  if (breakdown) params.set('breakdown', breakdown);
  return `/admin/biblioteca/relatorios${params.size ? `?${params}` : ''}`;
}

export default async function BibliotecaRelatoriosSalvosPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string; locationId?: string; subjectId?: string; datasets?: string | string[]; metrics?: string | string[]; formulas?: string; breakdown?: string }> }) {
  const filtrosAtuais = await searchParams;
  const reports = await getBibliotecaRelatoriosSalvos();
  return <div className="area-page">
    <div className="admin-page-header"><div><h1 className="admin-page-title">Relatórios salvos</h1><p className="admin-page-subtitle">Definições pessoais com filtros reutilizáveis da Biblioteca.</p></div><Link href="/admin/biblioteca/relatorios" className="profile-form-btn profile-form-btn-secondary">Voltar aos relatórios</Link></div>
    <section className="area-section"><h2>Salvar filtros atuais</h2><form action={createReport} className="module-grid align-start">
      <label className="profile-form-field"><span>Nome da definição</span><input name="nome" minLength={3} maxLength={80} required className="profile-form-input" /></label>
      <input type="hidden" name="from" value={filtrosAtuais.from ?? ''} /><input type="hidden" name="to" value={filtrosAtuais.to ?? ''} /><input type="hidden" name="locationId" value={filtrosAtuais.locationId ?? ''} /><input type="hidden" name="subjectId" value={filtrosAtuais.subjectId ?? ''} />
      <input type="hidden" name="formulas" value={JSON.stringify(parseBibliotecaReportFormulas(filtrosAtuais.formulas))} />
      <input type="hidden" name="breakdown" value={parseBibliotecaReportBreakdown(filtrosAtuais.breakdown) ?? ''} />
      <fieldset className="profile-form-field"><legend>Conjuntos do relatório</legend>{bibliotecaReportDatasets.map(({ id, label }) => <label key={id} className="form-check-label"><input type="checkbox" name="datasets" value={id} defaultChecked={normalizeBibliotecaReportDatasets(typeof filtrosAtuais.datasets === 'string' ? filtrosAtuais.datasets.split(',') : filtrosAtuais.datasets).includes(id)} /> {label}</label>)}</fieldset>
      <fieldset className="profile-form-field"><legend>Métricas</legend><input type="hidden" name="metrics" value="" />{bibliotecaReportMetrics.map(({ id, label }) => <label key={id} className="form-check-label"><input type="checkbox" name="metrics" value={id} defaultChecked={normalizeBibliotecaReportMetrics(typeof filtrosAtuais.metrics === 'string' ? filtrosAtuais.metrics.split(',') : filtrosAtuais.metrics).includes(id)} /> {label}</label>)}</fieldset>
      <p className="text-sm-muted">Filtros e conjuntos selecionados serão preservados na definição.</p>
      <button className="profile-form-btn profile-form-btn-primary">Salvar definição</button>
    </form></section>
    <section className="area-section"><h2>Suas definições</h2>{reports.length ? <div className="table-surface"><table className="admin-table"><thead><tr><th>Nome</th><th>Filtros</th><th>Atualizado</th><th>Ações</th></tr></thead><tbody>{reports.map((report) => <tr key={report.id}>
      <td>{report.nome}</td><td>{[report.filtros.from && `de ${report.filtros.from}`, report.filtros.to && `até ${report.filtros.to}`, report.filtros.locationId && 'localização selecionada', report.filtros.subjectId && 'assunto selecionado', ...(report.filtros.datasets ?? []).map((id) => bibliotecaReportDatasets.find((dataset) => dataset.id === id)?.label), `${report.filtros.metrics?.length ?? 0} métricas`, `${report.filtros.formulas?.length ?? 0} fórmulas`, report.filtros.breakdown && `agregar por ${bibliotecaReportBreakdowns.find((item) => item.id === report.filtros.breakdown)?.label}`].filter(Boolean).join(' · ') || 'Sem filtros'}</td><td>{new Date(report.atualizado_em).toLocaleString('pt-BR')}</td>
      <td><div className="module-grid align-start"><Link href={reportHref(report.filtros)} className="profile-form-btn profile-form-btn-secondary">Executar</Link><form action={removeReport}><input type="hidden" name="id" value={report.id} /><button className="profile-form-btn profile-form-btn-secondary">Excluir</button></form></div></td>
    </tr>)}</tbody></table></div> : <p className="text-sm-muted">Nenhuma definição salva.</p>}</section>
  </div>;
}
