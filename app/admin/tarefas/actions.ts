'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { requireModuleAccess } from '@/lib/auth/permissions';

export async function getTarefasAdminData() {
  await requireModuleAccess('pode_gerenciar_tarefas', ['administrador', 'diretoria']);
  const supabase = await createClient();

  const [tarefasRes, pessoasRes, departamentosRes, funcoesRes] = await Promise.all([
    supabase
      .from('tarefas_institucionais')
      .select(`
        id, titulo, descricao, prioridade, status, prazo, concluida_em, criado_em,
        departamento:departamentos(id, nome, codigo_feb),
        funcao:departamento_funcoes(id, nome),
        tarefeiro:pessoas!tarefas_institucionais_atribuida_para_pessoa_id_fkey(id, nome, email)
      `)
      .order('criado_em', { ascending: false })
      .limit(100),
    supabase
      .from('pessoas')
      .select('id, nome, email')
      .eq('status', 'ativo')
      .order('nome'),
    supabase
      .from('departamentos')
      .select('id, nome, codigo_feb')
      .eq('ativo', true)
      .order('base_feb', { ascending: false })
      .order('ordem_exibicao', { ascending: true })
      .order('nome', { ascending: true }),
    supabase
      .from('departamento_funcoes')
      .select('id, nome, departamento_id')
      .eq('ativo', true)
      .order('nome'),
  ]);

  return {
    tarefas: tarefasRes.data ?? [],
    pessoas: pessoasRes.data ?? [],
    departamentos: departamentosRes.data ?? [],
    funcoes: funcoesRes.data ?? [],
  };
}

export async function criarTarefaPresidente(formData: {
  titulo: string;
  atribuida_para_pessoa_id: string;
  descricao?: string;
  departamento_id?: string;
  departamento_funcao_id?: string;
  prioridade?: string;
  prazo?: string;
}) {
  await requireModuleAccess('pode_gerenciar_tarefas', ['administrador', 'diretoria']);
  const supabase = await createClient();

  const { data, error } = await supabase.rpc('presidente_criar_tarefa', {
    p_titulo: formData.titulo,
    p_atribuida_para_pessoa_id: formData.atribuida_para_pessoa_id,
    p_descricao: formData.descricao || null,
    p_departamento_id: formData.departamento_id || null,
    p_departamento_funcao_id: formData.departamento_funcao_id || null,
    p_prioridade: formData.prioridade || 'media',
    p_prazo: formData.prazo || null,
  });

  if (error || !data) {
    return { success: false, message: error?.message || 'Não foi possível criar a tarefa.' };
  }

  revalidatePath('/admin/tarefas');
  revalidatePath('/minha-area');
  return { success: true, message: 'Tarefa atribuída com sucesso.' };
}

export async function atualizarStatusTarefaPresidente(tarefaId: string, status: string) {
  await requireModuleAccess('pode_gerenciar_tarefas', ['administrador', 'diretoria']);
  const supabase = await createClient();

  const { data, error } = await supabase.rpc('presidente_atualizar_status_tarefa', {
    p_tarefa_id: tarefaId,
    p_status: status,
  });

  if (error || data !== true) {
    return { success: false, message: error?.message || 'Não foi possível atualizar a tarefa.' };
  }

  revalidatePath('/admin/tarefas');
  revalidatePath('/minha-area');
  return { success: true, message: 'Status da tarefa atualizado.' };
}
