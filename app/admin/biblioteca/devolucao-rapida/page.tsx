import Link from 'next/link';
import { redirect } from 'next/navigation';
import { buildFlashNoticeUrl } from '@/lib/notificacoes/flash-notice';
import { requireModuleAccess } from '@/lib/auth/permissions';
import { devolverEmprestimoPorCodigo } from '../emprestimos/actions';

export const metadata = { title: 'Devolução rápida - Biblioteca GEEF' };

export default async function DevolucaoRapidaPage() {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);

  async function devolver(formData: FormData) {
    'use server';
    const result = await devolverEmprestimoPorCodigo(String(formData.get('codigo') ?? ''));
    if (result.success && result.emprestimoId) {
      redirect(`/admin/biblioteca/emprestimos/${result.emprestimoId}/comprovante?tipo=devolucao`);
    }
    redirect(buildFlashNoticeUrl('/admin/biblioteca/devolucao-rapida', {
      variant: result.success ? 'success' : 'error',
      message: result.message,
    }));
  }

  return (
    <div className="area-page">
      <div className="admin-page-header admin-page-header--title-add">
        <h1 className="admin-page-title">Devolução rápida</h1>
        <Link href="/admin/biblioteca/emprestimos" className="profile-form-btn profile-form-btn-secondary">Empréstimos</Link>
      </div>
      <section className="area-section">
        <div className="table-surface library-quick-return-panel">
          <p>Leia ou digite o código do exemplar para registrar a devolução. A operação usa a fila de reservas e as regras de circulação da Biblioteca.</p>
          <form action={devolver} className="admin-form module-grid align-start">
            <label className="profile-form-field" htmlFor="codigo-exemplar-devolucao">
              <span>Código do exemplar</span>
              <input
                autoComplete="off"
                autoFocus
                className="profile-form-input"
                id="codigo-exemplar-devolucao"
                maxLength={120}
                name="codigo"
                required
                spellCheck={false}
              />
            </label>
            <button className="profile-form-btn profile-form-btn-primary" type="submit">Registrar devolução</button>
          </form>
        </div>
      </section>
    </div>
  );
}
