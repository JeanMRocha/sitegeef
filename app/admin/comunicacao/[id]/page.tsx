import { unstable_rethrow } from 'next/navigation';
import { redirect } from 'next/navigation';
import { notFound } from 'next/navigation';
import { getPublicacaoById, updatePublicacao, deletePublicacao } from '../actions';
import {
  PublicacaoDeleteForm,
  PublicacaoForm,
  type PublicacaoDeleteState,
} from '../publicacao-form';
import { Suspense } from 'react';
import { buildFlashNoticeUrl } from '@/lib/notificacoes/flash-notice';
import { nomeExibicaoAutor } from '@/lib/pessoa-nome';
import {
  mensagemErroInesperado,
  registrarErroPublicacao,
  type PublicacaoFormState,
  type PublicacaoFormValues,
} from '@/lib/publicacoes-resultado';

export const metadata = {
  title: 'Publicação - Admin GEEF',
};

type PublicacaoDetalhe = {
  id: string;
  titulo: string;
  tipo?: string | null;
  conteudo?: string | null;
  status?: string | null;
  publicado_em?: string | null;
  autor?: {
    nome?: string | null;
    email?: string | null;
  } | null;
};

function valoresDoFormulario(formData: FormData): PublicacaoFormValues {
  return {
    titulo: (formData.get('titulo') as string) ?? '',
    tipo: (formData.get('tipo') as string) ?? '',
    conteudo: (formData.get('conteudo') as string) ?? '',
    autor_id: '',
    status: (formData.get('status') as string) ?? 'rascunho',
  };
}

async function handleSubmit(
  id: string,
  _prevState: PublicacaoFormState,
  formData: FormData,
): Promise<PublicacaoFormState> {
  'use server';

  const values = valoresDoFormulario(formData);

  try {
    const result = await updatePublicacao(id, {
      titulo: values.titulo || undefined,
      tipo: values.tipo || undefined,
      conteudo: values.conteudo || undefined,
      status: values.status || undefined,
    });

    if (!result.success) {
      // Sem redirect: a tela mostra a mensagem específica e mantém o digitado.
      return { error: result.error, values };
    }

    redirect(buildFlashNoticeUrl(`/admin/comunicacao/${id}`, { variant: 'success', message: 'Publicação salva.' }));
  } catch (error) {
    unstable_rethrow(error);
    registrarErroPublicacao({
      operacao: 'atualizar',
      categoria: 'erro_inesperado',
      publicacaoId: id,
    });
    return {
      error: { code: 'erro_inesperado', message: mensagemErroInesperado('atualizar') },
      values,
    };
  }
}

async function handleDelete(
  id: string,
  _prevState: PublicacaoDeleteState,
  _formData: FormData,
): Promise<PublicacaoDeleteState> {
  'use server';

  try {
    const result = await deletePublicacao(id);

    if (!result.success) {
      // Sem redirect: não perde edições ainda não salvas no formulário acima.
      return { error: result.error };
    }

    redirect(buildFlashNoticeUrl('/admin/comunicacao', { variant: 'success', message: 'Publicação excluída.' }));
  } catch (error) {
    unstable_rethrow(error);
    registrarErroPublicacao({
      operacao: 'excluir',
      categoria: 'erro_inesperado',
      publicacaoId: id,
    });
    return {
      error: { code: 'erro_inesperado', message: mensagemErroInesperado('excluir') },
    };
  }
}

async function PublicacaoContent({ id }: { id: string }) {
  const publicacao = (await getPublicacaoById(id)) as PublicacaoDetalhe | null;
  if (!publicacao) {
    notFound();
  }

  return (
    <div>
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">{publicacao.titulo}</h1>
          <p className="admin-page-subtitle">Por {nomeExibicaoAutor(publicacao.autor)}</p>
        </div>
      </div>

      <div className="admin-card form-panel-centered-lg mb-2">
        <h2 className="form-card-title">Editar Publicação</h2>
        <PublicacaoForm
          action={handleSubmit.bind(null, id)}
          initialValues={{
            titulo: publicacao.titulo,
            tipo: publicacao.tipo || '',
            conteudo: publicacao.conteudo || '',
            autor_id: '',
            status: publicacao.status || 'rascunho',
          }}
          mostrarStatus
          submitLabel="✅ Salvar"
          cancelHref="/admin/comunicacao"
          cancelLabel="← Voltar"
        />
        {publicacao.publicado_em && (
          <div className="admin-form-group panel-accent-card content-surface-note-danger">
            <p className="text-sm-muted">
              ✓ Publicado em {new Date(publicacao.publicado_em).toLocaleDateString('pt-BR', { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
            </p>
          </div>
        )}
      </div>

      <div className="admin-card form-panel-centered-lg content-surface-note-danger">
        <h2 className="form-card-title text-danger">Zona de Perigo</h2>
        <PublicacaoDeleteForm action={handleDelete.bind(null, id)} />
      </div>
    </div>
  );
}

type PublicacaoParams = {
  id: string;
};

export default async function PublicacaoPage({ params }: { params: Promise<PublicacaoParams> }) {
  const resolvedParams = await params;
  return (
    <Suspense fallback={<div className="suspense-center">Carregando...</div>}>
      <PublicacaoContent id={resolvedParams.id} />
    </Suspense>
  );
}
