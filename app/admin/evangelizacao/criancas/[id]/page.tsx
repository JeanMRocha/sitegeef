import { ConfirmSubmitButton } from '@/components/admin/confirm-submit-button';
import { notFound } from 'next/navigation';
import { assertMutationSucceeded } from '@/lib/admin/mutation-result';
import { unstable_rethrow } from 'next/navigation';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { getCriancaById, updateCrianca, deleteCrianca, getTurmas } from '../../actions';
import { Suspense } from 'react';
import { buildFlashNoticeUrl } from '@/lib/notificacoes/flash-notice';
import { LgpdFormNotice } from '@/components/lgpd/lgpd-form-notice';

export const metadata = {
  title: 'Criança - Admin GEEF',
};

async function handleSubmit(id: string, formData: FormData) {
  'use server';

  try {
    assertMutationSucceeded(await updateCrianca(id, {
      turma_id: formData.get('turma_id') as string,
      restricoes: (formData.get('restricoes') as string) || undefined,
      autorizacoes: (formData.get('autorizacoes') as string) || undefined,
      status: formData.get('status') as string,
    }));

    redirect(buildFlashNoticeUrl(`/admin/evangelizacao/criancas/${id}`, { variant: 'success', message: 'Criança salva.' }));
  } catch (error) {
    unstable_rethrow(error);
    console.error('Erro:', error);
    redirect(buildFlashNoticeUrl(`/admin/evangelizacao/criancas/${id}`, { variant: 'error', message: 'Não foi possível salvar a criança.' }));
    return;
  }
}

async function handleDelete(id: string) {
  'use server';

  try {
    assertMutationSucceeded(await deleteCrianca(id));
    redirect(buildFlashNoticeUrl('/admin/evangelizacao/criancas', { variant: 'success', message: 'Criança removida.' }));
  } catch (error) {
    unstable_rethrow(error);
    console.error('Erro:', error);
    redirect(buildFlashNoticeUrl('/admin/evangelizacao/criancas', { variant: 'error', message: 'Não foi possível remover a criança.' }));
    return;
  }
}

async function CriancaContent({ id }: { id: string }) {
  const crianca = await getCriancaById(id);
  if (!crianca) notFound();
  const turmas = await getTurmas();

  return (
    <div>
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">{crianca.pessoa?.nome}</h1>
          <p className="admin-page-subtitle">Responsável: {crianca.responsavel?.nome}</p>
        </div>
        <form action={handleDelete.bind(null, id)} style={{ display: 'inline' }}>
          <ConfirmSubmitButton className="admin-btn" style={{
              backgroundColor: 'rgba(239, 68, 68, 0.1)',
              color: '#ef4444',
              border: '1px solid rgba(239, 68, 68, 0.3)',
            }} message={'Deletar?'}>
            ✕ Deletar
          </ConfirmSubmitButton>
        </form>
      </div>

      <div className="admin-card" style={{ maxWidth: '700px', margin: '0 auto' }}>
        <form action={handleSubmit.bind(null, id)}>
          <LgpdFormNotice text="Usamos estes dados para acompanhar a turma e manter as autorizações registradas." />
          <div className="admin-form-group">
            <label>Turma *</label>
            <select
              name="turma_id"
              defaultValue={crianca.turma?.id}
              required
              style={{
                padding: '0.65rem 0.85rem',
                border: '1px solid var(--admin-border)',
                borderRadius: '0.6rem',
                fontFamily: 'var(--font-body)',
                fontSize: '0.95rem',
                color: 'var(--text)',
              }}
            >
              <option value="">— Selecione —</option>
              {turmas.map((t: any) => (
                <option key={t.id} value={t.id}>
                  {t.nome}
                </option>
              ))}
            </select>
          </div>

          <div className="admin-form-group">
            <label>Restrições</label>
            <textarea
              name="restricoes"
              defaultValue={crianca.restricoes || ''}
              rows={2}
              style={{
                padding: '0.65rem 0.85rem',
                border: '1px solid var(--admin-border)',
                borderRadius: '0.6rem',
                fontFamily: 'var(--font-body)',
                fontSize: '0.95rem',
                color: 'var(--text)',
                resize: 'vertical',
              }}
            />
          </div>

          <div className="admin-form-group">
            <label>Autorizações</label>
            <textarea
              name="autorizacoes"
              defaultValue={crianca.autorizacoes || ''}
              rows={2}
              style={{
                padding: '0.65rem 0.85rem',
                border: '1px solid var(--admin-border)',
                borderRadius: '0.6rem',
                fontFamily: 'var(--font-body)',
                fontSize: '0.95rem',
                color: 'var(--text)',
                resize: 'vertical',
              }}
            />
          </div>

          <div className="admin-form-group">
            <label>Status *</label>
            <select
              name="status"
              defaultValue={crianca.status}
              required
              style={{
                padding: '0.65rem 0.85rem',
                border: '1px solid var(--admin-border)',
                borderRadius: '0.6rem',
                fontFamily: 'var(--font-body)',
                fontSize: '0.95rem',
                color: 'var(--text)',
              }}
            >
              <option value="ativa">✓ Ativa</option>
              <option value="inativa">Inativa</option>
            </select>
          </div>

          <div style={{ display: 'flex', gap: '1rem', marginTop: '2rem' }}>
            <button type="submit" className="admin-btn admin-btn-primary">
              ✅ Salvar
            </button>
            <Link href="/admin/evangelizacao/criancas" className="admin-btn admin-btn-secondary">
              ← Voltar
            </Link>
          </div>
        </form>
      </div>
    </div>
  );
}

export default async function CriancaPage({ params }: { params: Promise<any> }) {
  const resolvedParams = await params;
  return (
    <Suspense fallback={<div style={{ padding: '2rem', textAlign: 'center' }}>Carregando...</div>}>
      <CriancaContent id={resolvedParams.id} />
    </Suspense>
  );
}
