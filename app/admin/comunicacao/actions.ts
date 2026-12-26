'use server';

import { createClient } from '@/lib/supabase/server';
import { deletePublicacaoRecord, getPublicacao, insertPublicacao, listPessoasDisponiveis, listPublicacoes, updatePublicacaoRecord } from '@/lib/publicacoes-repository';
import {
  erroNaoEncontradaOuSemPermissao,
  erroValidacao,
  mapearErroPublicacao,
  registrarErroPublicacao,
  type PublicacaoMutationResult,
  type PublicacaoOperacao,
} from '@/lib/publicacoes-resultado';

const STATUS_VALIDOS = ['rascunho', 'revisao', 'aprovado', 'publicado'];

/**
 * Converte uma falha (erro do Supabase ou exceção) em resultado estruturado,
 * registrando o log estruturado no servidor. A mensagem devolvida é sempre
 * o texto mapeado em lib/publicacoes-resultado.ts — nunca o detalhe interno.
 */
function falha<TData>(
  operacao: PublicacaoOperacao,
  error: unknown,
  publicacaoId?: string,
): PublicacaoMutationResult<TData> {
  const mapeado = mapearErroPublicacao(operacao, error);
  registrarErroPublicacao({
    operacao,
    categoria: mapeado.error.code,
    codigoSupabase: mapeado.codigoSupabase,
    status: mapeado.status,
    publicacaoId: publicacaoId ?? null,
  });
  return { success: false, error: mapeado.error };
}

export async function getPublicacoes(status?: string) {
  try {
    const supabase = await createClient();

    const { data, error } = await listPublicacoes(supabase, status);

    if (error) {
      // Mantém o fallback [] das leituras do admin, mas registra a falha:
      // lista vazia por erro não pode ser indistinguível de lista vazia real
      // no log do servidor.
      const mapeado = mapearErroPublicacao('listar', error);
      registrarErroPublicacao({
        operacao: 'listar',
        categoria: mapeado.error.code,
        codigoSupabase: mapeado.codigoSupabase,
        status: mapeado.status,
      });
      return [];
    }

    return data || [];
  } catch (error) {
    const mapeado = mapearErroPublicacao('listar', error);
    registrarErroPublicacao({
      operacao: 'listar',
      categoria: mapeado.error.code,
      codigoSupabase: mapeado.codigoSupabase,
      status: mapeado.status,
    });
    return [];
  }
}

export async function getPublicacaoById(id: string) {
  try {
    const supabase = await createClient();

    const { data, error } = await getPublicacao(supabase, id);

    if (error) {
      // PGRST116 = nenhuma linha no .single(): é o "não encontrada" legítimo
      // da tela de edição, não uma falha — não polui o log de erros.
      if ((error as { code?: unknown }).code !== 'PGRST116') {
        const mapeado = mapearErroPublicacao('obter', error);
        registrarErroPublicacao({
          operacao: 'obter',
          categoria: mapeado.error.code,
          codigoSupabase: mapeado.codigoSupabase,
          status: mapeado.status,
          publicacaoId: id,
        });
      }
      return null;
    }

    return data;
  } catch (error) {
    const mapeado = mapearErroPublicacao('obter', error);
    registrarErroPublicacao({
      operacao: 'obter',
      categoria: mapeado.error.code,
      codigoSupabase: mapeado.codigoSupabase,
      status: mapeado.status,
      publicacaoId: id,
    });
    return null;
  }
}

export async function createPublicacao(formData: {
  titulo: string;
  tipo?: string;
  conteudo?: string;
  autor_id: string;
}): Promise<PublicacaoMutationResult<{ id: string }>> {
  if (!formData.titulo?.trim()) {
    return {
      success: false,
      error: erroValidacao(
        'Informe o título da publicação. O texto digitado continua nesta tela.',
      ),
    };
  }
  if (!formData.autor_id?.trim()) {
    return {
      success: false,
      error: erroValidacao(
        'Selecione o autor da publicação. O texto digitado continua nesta tela.',
      ),
    };
  }

  try {
    const supabase = await createClient();

    const { data, error } = await insertPublicacao(supabase, formData);

    if (error) return falha('criar', error);
    if (!data?.id) return falha('criar', new Error('insert sem retorno'));

    return { success: true, data: { id: data.id } };
  } catch (error) {
    return falha('criar', error);
  }
}

export async function updatePublicacao(
  id: string,
  formData: {
    titulo?: string;
    tipo?: string;
    conteudo?: string;
    status?: string;
  }
): Promise<PublicacaoMutationResult> {
  if (formData.titulo !== undefined && !formData.titulo.trim()) {
    return {
      success: false,
      error: erroValidacao(
        'Informe o título da publicação. O texto digitado continua nesta tela.',
      ),
    };
  }
  if (formData.status !== undefined && !STATUS_VALIDOS.includes(formData.status)) {
    return {
      success: false,
      error: erroValidacao(
        'Selecione um status válido para a publicação. O texto digitado continua nesta tela.',
      ),
    };
  }

  try {
    const supabase = await createClient();

    const { data, error } = await updatePublicacaoRecord(supabase, id, formData);

    if (error) return falha('atualizar', error, id);
    if (!data || data.length === 0) {
      const erro = erroNaoEncontradaOuSemPermissao('atualizar');
      registrarErroPublicacao({
        operacao: 'atualizar',
        categoria: erro.code,
        publicacaoId: id,
      });
      return { success: false, error: erro };
    }

    return { success: true, data: undefined };
  } catch (error) {
    return falha('atualizar', error, id);
  }
}

export async function deletePublicacao(id: string): Promise<PublicacaoMutationResult> {
  try {
    const supabase = await createClient();

    const { data, error } = await deletePublicacaoRecord(supabase, id);

    if (error) return falha('excluir', error, id);
    if (!data || data.length === 0) {
      const erro = erroNaoEncontradaOuSemPermissao('excluir');
      registrarErroPublicacao({
        operacao: 'excluir',
        categoria: erro.code,
        publicacaoId: id,
      });
      return { success: false, error: erro };
    }

    return { success: true, data: undefined };
  } catch (error) {
    return falha('excluir', error, id);
  }
}

export async function getPessoasDisponiveis() {
  try {
    const supabase = await createClient();

    const { data, error } = await listPessoasDisponiveis(supabase);

    if (error) {
      const mapeado = mapearErroPublicacao('listar_autores', error);
      registrarErroPublicacao({
        operacao: 'listar_autores',
        categoria: mapeado.error.code,
        codigoSupabase: mapeado.codigoSupabase,
        status: mapeado.status,
      });
      return [];
    }

    return data || [];
  } catch (error) {
    const mapeado = mapearErroPublicacao('listar_autores', error);
    registrarErroPublicacao({
      operacao: 'listar_autores',
      categoria: mapeado.error.code,
      codigoSupabase: mapeado.codigoSupabase,
      status: mapeado.status,
    });
    return [];
  }
}
