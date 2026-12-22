import Link from 'next/link';
import { redirect } from 'next/navigation';
import { buildFlashNoticeUrl } from '@/lib/notificacoes/flash-notice';
import { getBibliotecaResumoVisitas, registrarVisitaBiblioteca } from './actions';
import { checkModuleAccess } from '@/lib/auth/permissions';

export const metadata = { title: 'Visitas à Biblioteca GEEF' };

function localDate(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function isValidDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export default async function BibliotecaVisitasPage({ searchParams }: {
  searchParams: Promise<{ de?: string; ate?: string }>;
}) {
  const query = await searchParams;
  const today = localDate(new Date());
  const defaultStart = new Date();
  defaultStart.setDate(defaultStart.getDate() - 29);
  const requestedFrom = query.de && isValidDate(query.de) ? query.de : localDate(defaultStart);
  const requestedTo = query.ate && isValidDate(query.ate) ? query.ate : today;
  const fromTime = new Date(`${requestedFrom}T00:00:00.000Z`).getTime();
  const toTime = new Date(`${requestedTo}T00:00:00.000Z`).getTime();
  const validPeriod = fromTime <= toTime && toTime <= new Date(`${today}T00:00:00.000Z`).getTime()
    && toTime - fromTime <= 365 * 86_400_000;
  const from = validPeriod ? requestedFrom : localDate(defaultStart);
  const to = validPeriod ? requestedTo : today;
  const [rows, canOperate] = await Promise.all([
    getBibliotecaResumoVisitas(from, to),
    checkModuleAccess('pode_biblioteca_operar', ['bibliotecario']),
  ]);
  const totals = rows.reduce((result, row) => ({
    associados: result.associados + Number(row.associados),
    visitantes: result.visitantes + Number(row.visitantes),
    total: result.total + Number(row.total),
  }), { associados: 0, visitantes: 0, total: 0 });

  async function submit(formData: FormData) {
    'use server';
    const result = await registrarVisitaBiblioteca(formData);
    const periodUrl = `/admin/biblioteca/visitas?de=${encodeURIComponent(String(formData.get('de') ?? ''))}&ate=${encodeURIComponent(String(formData.get('ate') ?? ''))}`;
    redirect(buildFlashNoticeUrl(periodUrl, {
      variant: result.success ? 'success' : 'error',
      message: result.message,
    }));
  }

  return <div className="area-page">
    <div className="admin-page-header">
      <div><h1 className="admin-page-title">Visitas à Biblioteca</h1><p className="admin-page-subtitle">Contagem agregada de associados e visitantes, sem guardar dados pessoais de quem compareceu.</p></div>
      <Link href="/admin/biblioteca/sistema" className="profile-form-btn profile-form-btn-secondary">Sistema da Biblioteca</Link>
    </div>

    {canOperate && <section className="area-section" aria-labelledby="biblioteca-registrar-visita-title">
      <h2 id="biblioteca-registrar-visita-title">Registrar contagem</h2>
      <div className="table-surface">
        <form action={submit} className="admin-form module-grid align-start">
          <input type="hidden" name="de" value={from} />
          <input type="hidden" name="ate" value={to} />
          <label className="profile-form-field"><span>Data</span><input className="profile-form-input" type="date" name="data_visita" defaultValue={today} max={today} required /></label>
          <label className="profile-form-field"><span>Categoria</span><select className="profile-form-input" name="tipo" defaultValue="visitante"><option value="associado">Associados</option><option value="visitante">Visitantes</option></select></label>
          <label className="profile-form-field"><span>Quantidade</span><input className="profile-form-input" type="number" name="quantidade" min={-500} max={500} step={1} required /><small>Valor positivo adiciona visitas; negativo corrige a contagem existente.</small></label>
          <label className="profile-form-field"><span>Justificativa da correção</span><input className="profile-form-input" name="motivo_ajuste" minLength={8} maxLength={200} /><small>Obrigatória para quantidades negativas; não informe nomes nem dados pessoais.</small></label>
          <button className="profile-form-btn profile-form-btn-primary" type="submit">Registrar</button>
        </form>
      </div>
    </section>}

    <section className="area-section" aria-labelledby="biblioteca-visitas-totais-title">
      <h2 id="biblioteca-visitas-totais-title">Resumo do período</h2>
      <form className="module-grid align-start" method="get">
        <label className="profile-form-field"><span>De</span><input className="profile-form-input" type="date" name="de" defaultValue={from} max={today} required /></label>
        <label className="profile-form-field"><span>Até</span><input className="profile-form-input" type="date" name="ate" defaultValue={to} max={today} required /></label>
        <button className="profile-form-btn profile-form-btn-secondary" type="submit">Aplicar período</button>
      </form>
      <div className="module-grid">
        <article className="admin-card"><p className="text-xs-muted">Associados</p><strong className="admin-page-title">{totals.associados}</strong></article>
        <article className="admin-card"><p className="text-xs-muted">Visitantes</p><strong className="admin-page-title">{totals.visitantes}</strong></article>
        <article className="admin-card"><p className="text-xs-muted">Total de visitas</p><strong className="admin-page-title">{totals.total}</strong></article>
      </div>
      <div className="table-surface">
        <table className="admin-table">
          <thead><tr><th>Data</th><th>Associados</th><th>Visitantes</th><th>Total</th></tr></thead>
          <tbody>{rows.map((row) => <tr key={row.data_visita}><th scope="row">{new Date(`${row.data_visita}T00:00:00`).toLocaleDateString('pt-BR')}</th><td>{row.associados}</td><td>{row.visitantes}</td><td><strong>{row.total}</strong></td></tr>)}</tbody>
        </table>
      </div>
    </section>
  </div>;
}
