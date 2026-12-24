'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { requireModuleAccess } from '@/lib/auth/permissions';

export async function getSolicitacoesVoluntariadoData() {
  await requireModuleAccess('pode_gerenciar_tarefas', ['administrador', 'diretoria']);
  const supabase = await createClient();

  const [solicitacoesRes, pessoasRes] = await Promise.all([
    supabase
      .from('solicitacoes_voluntariado')
      .select(`
        id, nome, email, disponibilidade, status, observacao_diretoria,
        analisado_em, criado_em, pessoa_id,
        departamentos(nome, codigo_feb)
      `)
      .order('criado_em', { ascending: false })
      .limit(100),
    supabase
      .from('pessoas')
      .select('id, nome, email')
      .eq('status', 'ativo')
      .order('nome'),
  ]);

  return {
    solicitacoes: solicitacoesRes.data ?? [],
    pessoas: pessoasRes.data ?? [],
  };
}

export async function aprovarSolicitacaoVoluntariado(solicitacaoId: string, observacao?: string) {
  await requireModuleAccess('pode_gerenciar_tarefas', ['administrador', 'diretoria']);
  const supabase = await createClient();

  const { data, error } = await supabase.rpc('diretoria_aprovar_solicitacao_voluntariado', {
    p_solicitacao_id: solicitacaoId,
    p_observacao: observacao || null,
  });

  if (error || !data) {
    return {
      success: false,
      message: error?.message || 'Não foi possível aprovar a solicitação.',
    };
  }

  revalidatePath('/admin/pessoas/solicitacoes-voluntariado');
  revalidatePath('/admin/pessoas');
  return {
    success: true,
    message: 'Solicitação aprovada e papel de tarefeiro atribuído.',
  };
}

export async function recusarSolicitacaoVoluntariado(solicitacaoId: string, observacao?: string) {
  await requireModuleAccess('pode_gerenciar_tarefas', ['administrador', 'diretoria']);
  const supabase = await createClient();

  const { data, error } = await supabase.rpc('diretoria_recusar_solicitacao_voluntariado', {
    p_solicitacao_id: solicitacaoId,
    p_observacao: observacao || null,
  });

  if (error || data !== true) {
    return {
      success: false,
      message: error?.message || 'Não foi possível recusar a solicitação.',
    };
  }

  revalidatePath('/admin/pessoas/solicitacoes-voluntariado');
  return {
    success: true,
    message: 'Solicitação marcada como recusada.',
  };
}

export async function atribuirPapelTarefeiroDireto(pessoaId: string) {
  await requireModuleAccess('pode_gerenciar_tarefas', ['administrador', 'diretoria']);
  const supabase = await createClient();

  const { data, error } = await supabase.rpc('diretoria_atribuir_papel_tarefeiro', {
    p_pessoa_id: pessoaId,
  });

  if (error || data !== true) {
    return {
      success: false,
      message: error?.message || 'Não foi possível atribuir o papel de tarefeiro.',
    };
  }

  revalidatePath('/admin/pessoas/solicitacoes-voluntariado');
  revalidatePath('/admin/pessoas');
  return {
    success: true,
    message: 'Papel de tarefeiro atribuído com sucesso.',
  };
}
