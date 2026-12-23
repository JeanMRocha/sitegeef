import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { encerrarInventario, getInventario, registrarCodigo, registrarListaCodigos } from '../actions';
import { getCatalogReferences } from '../../cadastros/actions';
import { getSituacoesExemplares } from '../../situacoes/actions';
import { checkModuleAccess } from '@/lib/auth/permissions';

export const metadata = { title: 'Conferência de inventário - Biblioteca GEEF' };

export default async function InventarioDetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams?: Promise<{ importados?: string; extras?: string; duplicados?: string }> }) {
  const { id } = await params;
  const result = searchParams ? await searchParams : {};
  const [{ inventario, itens }, references, situacoes] = await Promise.all([getInventario(id), getCatalogReferences(), getSituacoesExemplares({ includeInactive: true })]);
  if (!inventario) notFound();
  const canOperate = await checkModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  const situationLabels = Object.fromEntries(situacoes.map((situacao) => [situacao.codigo, situacao.nome]));
  const scope = [references.localizacoes.find((item) => item.id === inventario.localizacao_id)?.nome, references.assuntos.find((item) => item.id === inventario.assunto_id)?.nome, inventario.situacao_exemplar ? situacoes.find((item) => item.codigo === inventario.situacao_exemplar)?.nome ?? inventario.situacao_exemplar : null].filter(Boolean).join(' · ') || 'Acervo completo';
  const totals = { localizado: 0, pendente: 0, nao_localizado: 0, extra: 0 };
  for (const item of itens) totals[item.resultado] += 1;
  async function scan(formData: FormData) { 'use server'; await registrarCodigo(id, formData); redirect(`/admin/biblioteca/inventarios/${id}`); }
  async function importCodes(formData: FormData) {
    'use server';
    const imported = await registrarListaCodigos(id, formData);
    redirect(`/admin/biblioteca/inventarios/${id}?importados=${imported.localizados}&extras=${imported.extras}&duplicados=${imported.duplicados}`);
  }
  async function finish() { 'use server'; await encerrarInventario(id); redirect(`/admin/biblioteca/inventarios/${id}`); }
  return <div className="area-page">
    <div className="admin-page-header"><div><h1 className="admin-page-title">{inventario.titulo}</h1><p className="admin-page-subtitle">{inventario.estado === 'em_andamento' ? 'Sessão em andamento.' : 'Sessão concluída; consulte ausências e extras para revisão.'} · Escopo: {scope}</p></div><div className="module-grid align-start"><a href={`/api/admin/biblioteca/inventarios/${id}/exportar`} className="profile-form-btn profile-form-btn-secondary">Exportar reconciliação CSV</a><Link href="/admin/biblioteca/inventarios" className="profile-form-btn profile-form-btn-secondary">Histórico</Link></div></div>
    <section className="module-grid"><article className="admin-card"><p>Snapshot</p><strong>{inventario.total_snapshot}</strong></article><article className="admin-card"><p>Localizados</p><strong>{totals.localizado}</strong></article><article className="admin-card"><p>Pendentes</p><strong>{totals.pendente}</strong></article><article className="admin-card"><p>Ausentes</p><strong>{totals.nao_localizado}</strong></article><article className="admin-card"><p>Extras</p><strong>{totals.extra}</strong></article></section>
    {result.importados !== undefined && <p role="status" className="text-sm-muted">Lista processada: {result.importados} {result.importados === '1' ? 'exemplar localizado' : 'exemplares localizados'}, {result.extras ?? 0} {result.extras === '1' ? 'código extra' : 'códigos extras'} e {result.duplicados ?? 0} {result.duplicados === '1' ? 'repetição ignorada' : 'repetições ignoradas'}.</p>}
    {inventario.estado === 'em_andamento' && canOperate && <section className="area-section"><h2>Ler código do exemplar</h2><form action={scan} className="admin-form"><label className="profile-form-field"><span>Código</span><input name="codigo" required maxLength={120} autoFocus className="profile-form-input" placeholder="Bipe ou digite o código" /></label><button className="profile-form-btn profile-form-btn-primary">Registrar leitura</button></form><div className="area-section"><h3>Importar lista de códigos</h3><p className="text-sm-muted">Envie um arquivo TXT ou CSV UTF-8 com um código por linha. CSV pode usar cabeçalho opcional <code>codigo</code>. Até 5000 códigos e 2 MB; repetições no mesmo arquivo são ignoradas.</p><form action={importCodes} className="admin-form"><label className="profile-form-field"><span>Arquivo TXT ou CSV</span><input name="arquivo" type="file" accept=".txt,.csv,text/plain,text/csv" required /></label><button className="profile-form-btn profile-form-btn-secondary">Importar códigos</button></form></div><form action={finish} className="mt-4"><button className="profile-form-btn profile-form-btn-secondary">Encerrar e classificar pendências como ausentes</button></form></section>}
    {inventario.estado === 'em_andamento' && !canOperate && <p className="text-sm-muted">Leitura e encerramento da sessão exigem permissão de operação da Biblioteca.</p>}
    <section className="area-section"><h2>Itens conferidos e pendentes</h2><div className="table-surface"><table className="admin-table"><thead><tr><th>Código</th><th>Obra</th><th>Situação atual</th><th>Conferência</th><th>Leitura em</th></tr></thead><tbody>{itens.map((item) => <tr key={item.id}><td><strong>{item.codigo}</strong></td><td>{item.exemplares?.obra?.titulo ?? (item.resultado === 'extra' ? 'Código extra' : '—')}</td><td>{item.exemplares?.situacao ? situationLabels[item.exemplares.situacao] ?? item.exemplares.situacao : '—'}</td><td>{({ pendente: 'Pendente', localizado: 'Localizado', nao_localizado: 'Não localizado', extra: 'Extra' })[item.resultado]}</td><td>{item.localizado_em ? new Date(item.localizado_em).toLocaleString('pt-BR') : '—'}</td></tr>)}</tbody></table></div><p className="text-sm-muted">O encerramento não altera nem remove exemplares do catálogo.</p></section>
  </div>;
}
