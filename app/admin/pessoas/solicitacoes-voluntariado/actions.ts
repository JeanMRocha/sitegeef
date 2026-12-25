'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { requireModuleAccess } from '@/lib/auth/permissions';

export async function getPainelSindicanciaData() {
  await requireModuleAccess('pode_gerenciar_tarefas', ['administrador', 'diretoria']);
  const supabase = await createClient();

  const [regrasRes, candidaturasRes, pessoasRes] = await Promise.all([
    supabase.from('geef_regras_tarefeiro').select('*').eq('id', true).maybeSingle(),
    supabase
      .from('candidaturas_tarefeiro')
      .select(`
        id, status, respostas_guiadas, usa_rotina_especial, enviada_em, prazo_analise_em,
        meses_frequentador_apurado, presencas_estudo_apuradas, criterios_atendidos,
        decisao_motivo, decisao_regras_referencia, criado_em,
        pessoas(id, nome, email),
        departamentos(nome)
      `)
      .neq('status', 'rascunho')
      .order('enviada_em', { ascending: false, nullsFirst: false })
      .limit(100),
    supabase.from('pessoas').select('id, nome, email').eq('status', 'ativo').order('nome'),
  ]);

  return {
    regras: regrasRes.data ?? null,
    candidaturas: candidaturasRes.data ?? [],
    pessoas: pessoasRes.data ?? [],
  };
}

export async function configurarRegrasTarefeiro(payload: {
  meses_minimos_frequentador: number;
  estudos_minimos_periodo: number;
  periodo_estudos_meses: number;
  prazo_sindicancia_dias: number;
  dia_estudo_referencia: string;
  resumo_estatuto: string;
}) {
  await requireModuleAccess('pode_gerenciar_tarefas', ['administrador', 'diretoria']);
  const supabase = await createClient();

  const { data, error } = await supabase.rpc('diretoria_configurar_regras_tarefeiro', {
    p_meses_minimos_frequentador: payload.meses_minimos_frequentador,
    p_estudos_minimos_periodo: payload.estudos_minimos_periodo,
    p_periodo_estudos_meses: payload.periodo_estudos_meses,
    p_prazo_sindicancia_dias: payload.prazo_sindicancia_dias,
    p_dia_estudo_referencia: payload.dia_estudo_referencia,
    p_resumo_estatuto: payload.resumo_estatuto,
  });

  if (error || !data) {
    return { success: false, message: error?.message || 'Não foi possível salvar os critérios.' };
  }

  revalidatePath('/admin/pessoas/solicitacoes-voluntariado');
  revalidatePath('/estatuto-e-regras');
  revalidatePath('/minha-area');
  return { success: true, message: 'Critérios objetivos atualizados e publicados.' };
}

export async function tramitarCandidatura(payload: {
  candidatura_id: string;
  novo_status: 'em_sindicancia' | 'em_reuniao_diretoria' | 'aprovada' | 'negada';
  motivo?: string;
  regras_referencia?: string;
}) {
  await requireModuleAccess('pode_gerenciar_tarefas', ['administrador', 'diretoria']);
  const supabase = await createClient();

  const { data, error } = await supabase.rpc('diretoria_tramitar_candidatura_tarefeiro', {
    p_candidatura_id: payload.candidatura_id,
    p_novo_status: payload.novo_status,
    p_motivo: payload.motivo || null,
    p_regras_referencia: payload.regras_referencia || null,
  });

  if (error || !data) {
    return { success: false, message: error?.message || 'Não foi possível tramitar a candidatura.' };
  }

  revalidatePath('/admin/pessoas/solicitacoes-voluntariado');
  revalidatePath('/admin/pessoas');
  revalidatePath('/minha-area');
  return { success: true, message: `Candidatura atualizada para: ${payload.novo_status}.` };
}

export async function atribuirPapelTarefeiroDireto(pessoaId: string) {
  await requireModuleAccess('pode_gerenciar_tarefas', ['administrador', 'diretoria']);
  const supabase = await createClient();

  const { data, error } = await supabase.rpc('diretoria_atribuir_papel_tarefeiro', {
    p_pessoa_id: pessoaId,
  });

  if (error || data !== true) {
    return { success: false, message: error?.message || 'Não foi possível atribuir o papel de tarefeiro.' };
  }

  revalidatePath('/admin/pessoas/solicitacoes-voluntariado');
  revalidatePath('/admin/pessoas');
  return { success: true, message: 'Papel de tarefeiro atribuído com sucesso.' };
}
