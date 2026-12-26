'use client';

import Link from 'next/link';
import { useActionState, useEffect, useRef } from 'react';
import type {
  PublicacaoActionError,
  PublicacaoFormState,
  PublicacaoFormValues,
} from '@/lib/publicacoes-resultado';
import { nomeExibicaoAutor } from '@/lib/pessoa-nome';

export type PublicacaoFormAction = (
  prevState: PublicacaoFormState,
  formData: FormData,
) => Promise<PublicacaoFormState>;

type PessoaOption = {
  id: string;
  nome: string;
  email?: string | null;
};

type PublicacaoFormProps = {
  action: PublicacaoFormAction;
  initialValues: PublicacaoFormValues;
  /** Criação mostra Autor; edição mostra Status (autor não é editável hoje). */
  pessoas?: PessoaOption[];
  mostrarStatus?: boolean;
  avisoRascunho?: boolean;
  submitLabel: string;
  cancelHref: string;
  cancelLabel: string;
};

function ErroBanner({ error }: { error: PublicacaoActionError }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    ref.current?.focus();
  }, [error]);

  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="alert"
      className="admin-form-group panel-accent-card content-surface-note-danger"
    >
      <p className="text-sm-muted">{error.message}</p>
    </div>
  );
}

/**
 * Formulário de criar/editar publicação.
 *
 * Em caso de erro a server action devolve { error, values } em vez de
 * redirecionar: a tela continua a mesma, mostra a mensagem específica e os
 * campos voltam com o que foi digitado (defaultValue a partir do estado,
 * padrão do useActionState). Em caso de sucesso a action redireciona com o
 * flash notice, como antes.
 */
export function PublicacaoForm({
  action,
  initialValues,
  pessoas,
  mostrarStatus = false,
  avisoRascunho = false,
  submitLabel,
  cancelHref,
  cancelLabel,
}: PublicacaoFormProps) {
  const [state, formAction, pending] = useActionState<PublicacaoFormState, FormData>(
    action,
    { error: null, values: initialValues },
  );

  const values = state.values;
  const semAutores = pessoas !== undefined && pessoas.length === 0;

  return (
    <form action={formAction}>
      {state.error ? <ErroBanner error={state.error} /> : null}

      <div className="admin-form-group">
        <label htmlFor="publicacao-titulo">Título *</label>
        <input
          id="publicacao-titulo"
          type="text"
          name="titulo"
          placeholder="Título da publicação..."
          defaultValue={values.titulo}
          required
        />
      </div>

      <div className="grid-auto-300">
        <div className="admin-form-group">
          <label htmlFor="publicacao-tipo">Tipo</label>
          <select
            id="publicacao-tipo"
            name="tipo"
            className="profile-form-input form-control-full"
            defaultValue={values.tipo}
          >
            <option value="">Selecione um tipo</option>
            <option value="noticia">📰 Notícia</option>
            <option value="aviso">📢 Aviso</option>
            <option value="evento">📅 Evento</option>
            <option value="devotional">📖 Devocional</option>
            <option value="testemunho">💭 Testemunho</option>
            <option value="outro">📄 Outro</option>
          </select>
        </div>

        {pessoas !== undefined ? (
          <div className="admin-form-group">
            <label htmlFor="publicacao-autor">Autor *</label>
            <select
              id="publicacao-autor"
              name="autor_id"
              required
              className="profile-form-input form-control-full"
              defaultValue={values.autor_id}
            >
              <option value="">Selecione um autor</option>
              {pessoas.map((pessoa) => (
                <option key={pessoa.id} value={pessoa.id}>
                  {nomeExibicaoAutor(pessoa)}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        {mostrarStatus ? (
          <div className="admin-form-group">
            <label htmlFor="publicacao-status">Status</label>
            <select
              id="publicacao-status"
              name="status"
              defaultValue={values.status || 'rascunho'}
              className="profile-form-input form-control-full"
            >
              <option value="rascunho">📝 Rascunho</option>
              <option value="revisao">🔍 Revisão</option>
              <option value="aprovado">✓ Aprovado</option>
              <option value="publicado">🔔 Publicado</option>
            </select>
          </div>
        ) : null}
      </div>

      {semAutores ? (
        <div className="admin-form-group panel-accent-card content-surface-note-danger">
          <p className="text-sm-muted">
            Nenhum autor ativo disponível para selecionar. Verifique o cadastro de
            pessoas ou recarregue a página antes de criar a publicação.
          </p>
        </div>
      ) : null}

      <div className="admin-form-group">
        <label htmlFor="publicacao-conteudo">Conteúdo</label>
        <textarea
          id="publicacao-conteudo"
          name="conteudo"
          placeholder="Conteúdo da publicação..."
          rows={8}
          className="profile-input form-control-full"
          defaultValue={values.conteudo}
        />
      </div>

      {avisoRascunho ? (
        <div className="admin-form-group panel-accent-card">
          <p className="text-xs-muted">
            ℹ️ Esta publicação será criada como rascunho. Você poderá revisar e publicar depois.
          </p>
        </div>
      ) : null}

      <div className="form-actions-row">
        <button
          type="submit"
          className="admin-btn admin-btn-primary"
          disabled={pending}
          aria-disabled={pending}
        >
          {pending ? 'Salvando...' : submitLabel}
        </button>
        <Link href={cancelHref} className="admin-btn admin-btn-secondary">
          {cancelLabel}
        </Link>
      </div>
    </form>
  );
}

export type PublicacaoDeleteState = {
  error: PublicacaoActionError | null;
};

export type PublicacaoDeleteAction = (
  prevState: PublicacaoDeleteState,
  formData: FormData,
) => Promise<PublicacaoDeleteState>;

/**
 * Excluir sem redirecionar em caso de erro: a mensagem específica aparece na
 * zona de perigo e eventuais edições ainda não salvas no formulário acima
 * não são perdidas.
 */
export function PublicacaoDeleteForm({ action }: { action: PublicacaoDeleteAction }) {
  const [state, formAction, pending] = useActionState<PublicacaoDeleteState, FormData>(
    action,
    { error: null },
  );

  return (
    <form action={formAction}>
      {state.error ? <ErroBanner error={state.error} /> : null}
      <p className="text-sm-muted">
        Excluir esta publicação permanentemente.
      </p>
      <button
        type="submit"
        className="admin-btn admin-btn-secondary admin-btn-danger"
        disabled={pending}
        aria-disabled={pending}
      >
        {pending ? 'Excluindo...' : '🗑️ Excluir Publicação'}
      </button>
    </form>
  );
}
