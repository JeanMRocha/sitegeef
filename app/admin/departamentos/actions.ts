'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { calculateRange } from '@/lib/admin/query-helpers';
import { requireModuleAccess } from '@/lib/auth/permissions';

export async function getDepartamentos(page = 1, incluirInativos = true) {
  const supabase = await createClient();
  const pageSize = 40;
  const { start, end } = calculateRange(page, pageSize);

  try {
    let query = supabase
      .from('departamentos')
      .select(
        `
        *,
        departamento_membros (pessoa_id),
        departamento_funcoes (id, nome, ativo, responsavel_id, pessoas (nome))
      `,
        { count: 'exact' }
      )
      .order('base_feb', { ascending: false })
      .order('ordem_exibicao', { ascending: true })
      .order('nome', { ascending: true });

    if (!incluirInativos) {
      query = query.eq('ativo', true);
    }

    const { data, count, error } = await query.range(start, end);

    if (error) {
      return {
        departamentos: [],
        total: 0,
        page,
        pageSize,
      };
    }

    return {
      departamentos: data || [],
      total: count || 0,
      page,
      pageSize,
    };
  } catch {
    return {
      departamentos: [],
      total: 0,
      page,
      pageSize,
    };
  }
}

export async function getDepartamentoById(id: string) {
  const supabase = await createClient();

  try {
    const { data: departamento, error: deptError } = await supabase
      .from('departamentos')
      .select(
        `
        *,
        departamento_membros (id, pessoa_id, cargo, desde, pessoas (nome, email)),
        departamento_funcoes (id, nome, descricao, responsavel_id, ativo, pessoas (nome)),
        departamento_normas (id, titulo, versao, data_aprovacao, conteudo, ativo)
      `
      )
      .eq('id', id)
      .maybeSingle();

    if (deptError || !departamento) {
      return null;
    }

    return departamento;
  } catch {
    return null;
  }
}

export async function createDepartamento(formData: {
  nome: string;
  descricao?: string;
  coordenador_id?: string;
  vice_id?: string;
}) {
  const supabase = await createClient();

  try {
    const { data, error } = await supabase
      .from('departamentos')
      .insert([
        {
          nome: formData.nome,
          descricao: formData.descricao || null,
          coordenador_id: formData.coordenador_id || null,
          vice_id: formData.vice_id || null,
          ativo: true,
        },
      ])
      .select()
      .single();

    if (error) return null;

    return data;
  } catch {
    return null;
  }
}

export async function updateDepartamento(
  id: string,
  formData: {
    nome?: string;
    descricao?: string;
    coordenador_id?: string;
    vice_id?: string;
  }
) {
  const supabase = await createClient();

  try {
    const { error } = await supabase
      .from('departamentos')
      .update({
        ...formData,
      })
      .eq('id', id);

    if (error) return null;
  } catch {
    return { success: false };
  }

  return { success: true };
}

export async function toggleDepartamentoStatus(id: string, ativo: boolean) {
  await requireModuleAccess('pode_gerenciar_departamentos', ['administrador', 'diretoria']);
  const supabase = await createClient();

  try {
    const { data, error } = await supabase.rpc('geef_toggle_departamento_ativo', {
      p_departamento_id: id,
      p_ativo: ativo,
    });

    if (error || data !== true) return { success: false };
    revalidatePath('/admin/departamentos');
    revalidatePath(`/admin/departamentos/${id}`);
  } catch {
    return { success: false };
  }

  return { success: true };
}

export async function salvarDepartamentoFuncao(
  departamentoId: string,
  payload: { nome: string; descricao?: string; responsavel_id?: string; funcao_id?: string },
) {
  await requireModuleAccess('pode_gerenciar_departamentos', ['administrador', 'diretoria']);
  const supabase = await createClient();

  try {
    const { data, error } = await supabase.rpc('geef_salvar_departamento_funcao', {
      p_departamento_id: departamentoId,
      p_nome: payload.nome,
      p_descricao: payload.descricao || null,
      p_responsavel_id: payload.responsavel_id || null,
      p_funcao_id: payload.funcao_id || null,
    });

    if (error || !data) return { success: false };
    revalidatePath('/admin/departamentos');
    revalidatePath(`/admin/departamentos/${departamentoId}`);
    return { success: true, funcao: data };
  } catch {
    return { success: false };
  }
}

export async function toggleDepartamentoFuncao(
  funcaoId: string,
  ativo: boolean,
  departamentoId: string,
) {
  await requireModuleAccess('pode_gerenciar_departamentos', ['administrador', 'diretoria']);
  const supabase = await createClient();

  try {
    const { data, error } = await supabase.rpc('geef_toggle_departamento_funcao', {
      p_funcao_id: funcaoId,
      p_ativo: ativo,
    });

    if (error || data !== true) return { success: false };
    revalidatePath('/admin/departamentos');
    revalidatePath(`/admin/departamentos/${departamentoId}`);
    return { success: true };
  } catch {
    return { success: false };
  }
}

export async function salvarDepartamentoNorma(
  departamentoId: string,
  payload: {
    titulo: string;
    conteudo: string;
    versao?: string;
    data_aprovacao?: string;
    norma_id?: string;
  },
) {
  await requireModuleAccess('pode_gerenciar_departamentos', ['administrador', 'diretoria']);
  const supabase = await createClient();

  try {
    const { data, error } = await supabase.rpc('geef_salvar_departamento_norma', {
      p_departamento_id: departamentoId,
      p_titulo: payload.titulo,
      p_conteudo: payload.conteudo,
      p_versao: payload.versao || '1.0',
      p_data_aprovacao: payload.data_aprovacao || null,
      p_norma_id: payload.norma_id || null,
    });

    if (error || !data) return { success: false };
    revalidatePath(`/admin/departamentos/${departamentoId}`);
    return { success: true, norma: data };
  } catch {
    return { success: false };
  }
}

export async function toggleDepartamentoNorma(
  normaId: string,
  ativo: boolean,
  departamentoId: string,
) {
  await requireModuleAccess('pode_gerenciar_departamentos', ['administrador', 'diretoria']);
  const supabase = await createClient();

  try {
    const { data, error } = await supabase.rpc('geef_toggle_departamento_norma', {
      p_norma_id: normaId,
      p_ativo: ativo,
    });

    if (error || data !== true) return { success: false };
    revalidatePath(`/admin/departamentos/${departamentoId}`);
    return { success: true };
  } catch {
    return { success: false };
  }
}

export async function addMembro(
  departamentoId: string,
  pessoaId: string,
  cargo?: string,
  desde?: string
) {
  const supabase = await createClient();

  try {
    const { error } = await supabase.from('departamento_membros').insert([
      {
        departamento_id: departamentoId,
        pessoa_id: pessoaId,
        cargo: cargo || null,
        desde: desde || new Date().toISOString().split('T')[0],
      },
    ]);

    if (error) return { success: false };
  } catch {
    return { success: false };
  }

  return { success: true };
}

export async function removeMembro(id: string) {
  const supabase = await createClient();

  try {
    const { error } = await supabase.from('departamento_membros').delete().eq('id', id);

    if (error) return { success: false };
  } catch {
    return { success: false };
  }

  return { success: true };
}

export async function getPessoasDisponiveis() {
  const supabase = await createClient();

  try {
    const { data, error } = await supabase
      .from('pessoas')
      .select('id, nome, email')
      .eq('status', 'ativo')
      .order('nome');

    if (error) return [];

    return data || [];
  } catch {
    return [];
  }
}
