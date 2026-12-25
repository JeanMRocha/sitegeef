import Link from 'next/link';
import { checkModuleAccess } from '@/lib/auth/permissions';
import { createExemplarCodePattern, getExemplarCodePatterns, setExemplarCodePatternActive } from '../actions';

export const metadata = { title: 'Padrões de código de exemplares - Biblioteca GEEF' };

export default async function ExemplarCodePatternsPage() {
  const [patterns, canOperate] = await Promise.all([
    getExemplarCodePatterns(),
    checkModuleAccess('pode_biblioteca_operar', ['bibliotecario']),
  ]);

  return <div className="area-page">
    <div className="admin-page-header">
      <div><h1 className="admin-page-title">Padrões de código de exemplares</h1><p className="admin-page-subtitle">Defina sequências reutilizáveis para cadastrar cópias em lote.</p></div>
      <Link href="/admin/biblioteca/cadastros" className="profile-form-btn profile-form-btn-secondary">Voltar aos cadastros</Link>
    </div>

    {canOperate && <section className="area-section">
      <h2>Novo padrão</h2>
      <p className="text-sm-muted">Use letras, números e separadores simples. O número cresce em ordem e o banco ignora códigos já cadastrados.</p>
      <form action={createExemplarCodePattern} className="admin-form module-grid align-start">
        <label className="profile-form-field"><span>Nome do padrão</span><input name="nome" required minLength={2} maxLength={80} className="profile-form-input" placeholder="Acervo geral" /></label>
        <label className="profile-form-field"><span>Prefixo</span><input name="prefixo" maxLength={24} className="profile-form-input" placeholder="BIB-" /></label>
        <label className="profile-form-field"><span>Sufixo</span><input name="sufixo" maxLength={24} className="profile-form-input" placeholder="-GEEF" /></label>
        <label className="profile-form-field"><span>Dígitos reservados</span><input name="largura_numero" type="number" min={1} max={10} defaultValue={5} required className="profile-form-input" /></label>
        <button type="submit" className="profile-form-btn profile-form-btn-primary">Criar padrão</button>
      </form>
    </section>}

    <section className="area-section">
      <h2>Padrões cadastrados</h2>
      <div className="table-surface"><table className="admin-table"><thead><tr><th>Nome</th><th>Formato</th><th>Próximo candidato</th><th>Estado</th><th>Ação</th></tr></thead><tbody>
        {patterns.map((pattern) => {
          const nextCode = `${pattern.prefixo}${String(pattern.proximo_numero).padStart(pattern.largura_numero, '0')}${pattern.sufixo}`;
          async function toggleActive() {
            'use server';
            await setExemplarCodePatternActive(pattern.id, !pattern.ativo);
          }
          return <tr key={pattern.id}>
            <td><strong>{pattern.nome}</strong></td>
            <td><code>{pattern.prefixo}[número]{pattern.sufixo}</code></td>
            <td><code>{nextCode}</code> <span className="text-sm-muted">({pattern.largura_numero} dígitos)</span></td>
            <td>{pattern.ativo ? 'Ativo' : 'Inativo'}</td>
            <td>{canOperate ? <form action={toggleActive}><button type="submit" className="profile-form-btn profile-form-btn-secondary">{pattern.ativo ? 'Desativar' : 'Reativar'}</button></form> : '—'}</td>
          </tr>;
        })}
        {!patterns.length && <tr><td colSpan={5}>Nenhum padrão cadastrado.</td></tr>}
      </tbody></table></div>
      <p className="text-sm-muted">Desativar preserva a sequência e os exemplares existentes. Não é possível apagar padrões usados.</p>
    </section>
  </div>;
}
