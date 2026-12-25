import Link from 'next/link';
import { createCatalogReference, getCatalogReferences, setCatalogReferenceActive, type CatalogReference, type ReferenceKind } from './actions';
import { checkModuleAccess } from '@/lib/auth/permissions';

export const metadata = { title: 'Cadastros do catálogo - Biblioteca GEEF' };

const sections: Array<{ kind: ReferenceKind; title: string; description?: boolean }> = [
  { kind: 'autores', title: 'Autores' },
  { kind: 'editoras', title: 'Editoras' },
  { kind: 'assuntos', title: 'Assuntos e categorias' },
  { kind: 'locais_publicacao', title: 'Locais de publicação' },
  { kind: 'fornecedores', title: 'Fornecedores', description: true },
  { kind: 'localizacoes', title: 'Localizações', description: true },
  { kind: 'tipos_materiais', title: 'Tipos de material' },
  { kind: 'colecoes', title: 'Coleções', description: true },
  { kind: 'idiomas', title: 'Idiomas' },
  { kind: 'series', title: 'Séries', description: true },
  { kind: 'marcadores', title: 'Marcadores bibliográficos' },
];

function ReferenceSection({ kind, title, description, rows, canOperate }: { kind: ReferenceKind; title: string; description?: boolean; rows: CatalogReference[]; canOperate: boolean }) {
  async function create(formData: FormData) { 'use server'; await createCatalogReference(kind, formData); }
  return <section className="area-section"><h2>{title}</h2>
    {kind === 'assuntos' && canOperate && <p><Link href="/admin/biblioteca/cadastros/assuntos" className="profile-form-btn profile-form-btn-secondary">Gerenciar relações entre assuntos</Link></p>}
    {canOperate && <form action={create} className="admin-form module-grid align-start">
      <label className="profile-form-field"><span>Nome</span><input name="nome" required minLength={2} maxLength={kind === 'idiomas' || kind === 'marcadores' ? 120 : kind === 'assuntos' || kind === 'localizacoes' || kind === 'locais_publicacao' || kind === 'colecoes' || kind === 'series' ? 160 : 200} className="profile-form-input" /></label>
      {description && <label className="profile-form-field"><span>Descrição opcional</span><input name="descricao" maxLength={500} className="profile-form-input" /></label>}
      {kind === 'marcadores' && <label className="profile-form-field"><span>URL pública opcional</span><input name="url" type="url" maxLength={2048} placeholder="https://..." className="profile-form-input" /></label>}
      <button type="submit" className="profile-form-btn profile-form-btn-primary">Adicionar</button>
    </form>}
    <div className="table-surface"><table className="admin-table"><thead><tr><th>Nome</th>{description && <th>Descrição</th>}{kind === 'marcadores' && <th>URL</th>}<th>Estado</th><th>Ação</th></tr></thead><tbody>
      {rows.map((row) => <tr key={row.id}><td><strong>{row.nome}</strong></td>{description && <td>{row.descricao || '—'}</td>}{kind === 'marcadores' && <td>{row.url || '—'}</td>}<td>{row.ativo ? 'Ativo' : 'Inativo'}</td><td>
        {canOperate ? <form action={async () => { 'use server'; await setCatalogReferenceActive(kind, row.id, !row.ativo); }}><button type="submit" className="profile-form-btn profile-form-btn-secondary">{row.ativo ? 'Desativar' : 'Reativar'}</button></form> : '—'}
      </td></tr>)}
      {!rows.length && <tr><td colSpan={description ? 4 : kind === 'marcadores' ? 4 : 3}>Nenhum cadastro.</td></tr>}
    </tbody></table></div>
    <p className="text-sm-muted">Desativar preserva a referência em obras e exemplares existentes. {kind === 'marcadores' ? 'Marcadores ativos aparecem na ficha pública da obra.' : ''}</p>
  </section>;
}

export default async function CatalogReferencesPage() {
  const [references, canOperate] = await Promise.all([
    getCatalogReferences(),
    checkModuleAccess('pode_biblioteca_operar', ['bibliotecario']),
  ]);
  return <div className="area-page">
    <div className="admin-page-header"><div><h1 className="admin-page-title">Cadastros do catálogo</h1><p className="admin-page-subtitle">Mantenha as autoridades compartilhadas pela Biblioteca e Livraria.</p></div><div className="module-grid"><Link href="/admin/biblioteca/campos" className="profile-form-btn profile-form-btn-secondary">Campos personalizados</Link><Link href="/admin/biblioteca" className="profile-form-btn profile-form-btn-secondary">Voltar à Biblioteca</Link></div></div>
    <section className="area-section"><h2>Situações dos exemplares</h2><p>Configure os bloqueios de empréstimo e as regras de inventário.</p><div className="module-grid"><Link href="/admin/biblioteca/situacoes" className="profile-form-btn profile-form-btn-secondary">Gerenciar situações</Link><Link href="/admin/biblioteca/cadastros/padroes-codigo" className="profile-form-btn profile-form-btn-secondary">Padrões de código de exemplares</Link></div></section>
    {sections.map((section) => <ReferenceSection key={section.kind} {...section} rows={references[section.kind]} canOperate={canOperate} />)}
  </div>;
}
