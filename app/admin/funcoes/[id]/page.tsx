import { notFound } from 'next/navigation';
import { assertMutationSucceeded } from '@/lib/admin/mutation-result';
import { unstable_rethrow } from 'next/navigation';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { getFuncaoById, updateFuncao, toggleFuncaoStatus } from '../actions';
import { Suspense } from 'react';
import { buildFlashNoticeUrl } from '@/lib/notificacoes/flash-notice';

export const metadata = {
  title: 'Editar Função - Admin GEEF',
};

async function handleUpdate(id: string, formData: FormData) {
  'use server';

  try {
    assertMutationSucceeded(await updateFuncao(id, {
      nome: (formData.get('nome') as string) || undefined,
      descricao: (formData.get('descricao') as string) || undefined,
      escalavel: formData.get('escalavel') === 'on',
    }));

    redirect(buildFlashNoticeUrl(`/admin/pessoas/funcoes/${id}`, { variant: 'success', message: 'Função salva.' }));
  } catch (error) {
    unstable_rethrow(error);
    if (typeof error === 'object' && error !== null && 'digest' in error && String((error as { digest?: string }).digest || '').startsWith('NEXT_REDIRECT')) {
      throw error;
    }
    console.error('Erro ao atualizar função:', error);
    redirect(buildFlashNoticeUrl(`/admin/pessoas/funcoes/${id}`, { variant: 'error', message: 'Não foi possível salvar a função.' }));
    return;
  }
}

async function handleToggleStatus(id: string, novoStatus: boolean) {
  'use server';

  try {
    assertMutationSucceeded(await toggleFuncaoStatus(id, novoStatus));
    redirect(buildFlashNoticeUrl(`/admin/pessoas/funcoes/${id}`, { variant: 'success', message: 'Status atualizado.' }));
  } catch (error) {
    unstable_rethrow(error);
    if (typeof error === 'object' && error !== null && 'digest' in error && String((error as { digest?: string }).digest || '').startsWith('NEXT_REDIRECT')) {
      throw error;
    }
    console.error('Erro ao atualizar status:', error);
    redirect(buildFlashNoticeUrl(`/admin/pessoas/funcoes/${id}`, { variant: 'error', message: 'Não foi possível atualizar o status.' }));
    return;
  }
}

async function EditFuncaoContent({ id }: { id: string }) {
  const funcao = await getFuncaoById(id);
  if (!funcao) notFound();

  return (
    <div>
      {/* Header */}
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Editar Função</h1>
          <p className="admin-page-subtitle">{funcao.nome}</p>
        </div>
        <form action={handleToggleStatus.bind(null, id, !funcao.ativo)}>
          <button
            type="submit"
            className="admin-btn"
            style={{
              backgroundColor: funcao.ativo ? 'rgba(34, 197, 94, 0.1)' : 'rgba(107, 114, 128, 0.1)',
              color: funcao.ativo ? '#22c55e' : '#6b7280',
              border: `1px solid ${funcao.ativo ? 'rgba(34, 197, 94, 0.3)' : 'rgba(107, 114, 128, 0.3)'}`,
            }}
          >
            {funcao.ativo ? '✓ Ativa' : '○ Inativa'}
          </button>
        </form>
      </div>

      {/* Form */}
      <div className="admin-card" style={{ maxWidth: '600px', margin: '0 auto' }}>
        <form action={handleUpdate.bind(null, id)}>
          <div className="admin-form-group">
            <label>Nome da Função *</label>
            <input
              type="text"
              name="nome"
              defaultValue={funcao.nome}
              required
            />
          </div>

          <label className="tag" style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
            <input type="checkbox" name="escalavel" defaultChecked={funcao.escalavel} />
            <span>Usar em escalas</span>
          </label>

          <div className="admin-form-group">
            <label>Descrição</label>
            <textarea
              name="descricao"
              rows={4}
              defaultValue={funcao.descricao || ''}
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

          <div style={{ display: 'flex', gap: '1rem', marginTop: '2rem' }}>
            <button type="submit" className="admin-btn admin-btn-primary">
              ✅ Salvar
            </button>
            <Link href="/admin/pessoas/funcoes" className="admin-btn admin-btn-secondary">
              ❌ Cancelar
            </Link>
          </div>
        </form>
      </div>
    </div>
  );
}

export default async function EditFuncaoPage({ params }: { params: Promise<any> }) {
  const resolvedParams = await params;
  return (
    <Suspense fallback={<div style={{ padding: '2rem', textAlign: 'center' }}>Carregando...</div>}>
      <EditFuncaoContent id={resolvedParams.id} />
    </Suspense>
  );
}
