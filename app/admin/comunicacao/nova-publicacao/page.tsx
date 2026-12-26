import { unstable_rethrow } from 'next/navigation';
import { redirect } from 'next/navigation';
import { createPublicacao, getPessoasDisponiveis } from '../actions';
import { PublicacaoForm } from '../publicacao-form';
import { buildFlashNoticeUrl } from '@/lib/notificacoes/flash-notice';
import {
  mensagemErroInesperado,
  registrarErroPublicacao,
  type PublicacaoFormState,
  type PublicacaoFormValues,
} from '@/lib/publicacoes-resultado';

export const metadata = {
  title: 'Nova Publicação - Admin GEEF',
};

type PessoaOption = {
  id: string;
  nome: string;
  email?: string | null;
};

function valoresDoFormulario(formData: FormData): PublicacaoFormValues {
  return {
    titulo: (formData.get('titulo') as string) ?? '',
    tipo: (formData.get('tipo') as string) ?? '',
    conteudo: (formData.get('conteudo') as string) ?? '',
    autor_id: (formData.get('autor_id') as string) ?? '',
    status: 'rascunho',
  };
}

async function handleSubmit(
  _prevState: PublicacaoFormState,
  formData: FormData,
): Promise<PublicacaoFormState> {
  'use server';

  const values = valoresDoFormulario(formData);

  try {
    const result = await createPublicacao({
      titulo: values.titulo,
      tipo: values.tipo || undefined,
      conteudo: values.conteudo || undefined,
      autor_id: values.autor_id,
    });

    if (!result.success) {
      // Sem redirect: a tela mostra a mensagem específica e mantém o digitado.
      return { error: result.error, values };
    }

    redirect(buildFlashNoticeUrl(`/admin/comunicacao/${result.data.id}`, { variant: 'success', message: 'Publicação criada.' }));
  } catch (error) {
    unstable_rethrow(error);
    registrarErroPublicacao({ operacao: 'criar', categoria: 'erro_inesperado' });
    return {
      error: { code: 'erro_inesperado', message: mensagemErroInesperado('criar') },
      values,
    };
  }
}

type PageProps = {
  searchParams?: Promise<{ tipo?: string }>;
};

export default async function NovaPublicacaoPage({ searchParams }: PageProps) {
  const pessoas = (await getPessoasDisponiveis()) as PessoaOption[];
  const params = (await searchParams) ?? {};
  const tipoInicial = params.tipo === 'aviso' ? 'aviso' : '';

  return (
    <div>
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Nova Publicação</h1>
          <p className="admin-page-subtitle">Criar uma nova publicação</p>
        </div>
      </div>

      <div className="admin-card form-panel-centered-lg">
        <PublicacaoForm
          action={handleSubmit}
          initialValues={{
            titulo: '',
            tipo: tipoInicial,
            conteudo: '',
            autor_id: '',
            status: 'rascunho',
          }}
          pessoas={pessoas}
          avisoRascunho
          submitLabel="✅ Criar Rascunho"
          cancelHref="/admin/comunicacao"
          cancelLabel="❌ Cancelar"
        />
      </div>
    </div>
  );
}
