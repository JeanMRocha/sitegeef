'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { requireModuleAccess } from '@/lib/auth/permissions';

export async function getAntecedentesData() {
  await requireModuleAccess('pode_auditar_antecedentes', ['administrador', 'diretoria']);
  const supabase = await createClient();

  const [registrosRes, pessoasRes] = await Promise.all([
    supabase
      .from('evangelizacao_antecedentes')
      .select(`
        id, pessoa_id, orgao_emissor, protocolo, data_emissao, data_validade,
        status, arquivo_path, observacao_restrita, criado_em,
        pessoas(id, nome, email)
      `)
      .order('criado_em', { ascending: false })
      .limit(200),
    supabase
      .from('pessoas')
      .select('id, nome, email')
      .eq('status', 'ativo')
      .order('nome'),
  ]);

  return {
    registros: registrosRes.data ?? [],
    pessoas: pessoasRes.data ?? [],
  };
}

export async function registrarAntecedente(payload: {
  pessoa_id: string;
  orgao_emissor: string;
  data_emissao: string;
  data_validade: string;
  status: string;
  protocolo?: string;
  observacao_restrita?: string;
}) {
  await requireModuleAccess('pode_auditar_antecedentes', ['administrador', 'diretoria']);
  const supabase = await createClient();

  const { data, error } = await supabase.rpc('evangelizacao_registrar_antecedente', {
    p_pessoa_id: payload.pessoa_id,
    p_orgao_emissor: payload.orgao_emissor,
    p_data_emissao: payload.data_emissao,
    p_data_validade: payload.data_validade,
    p_status: payload.status || 'valido',
    p_protocolo: payload.protocolo || null,
    p_arquivo_path: null,
    p_observacao_restrita: payload.observacao_restrita || null,
  });

  if (error || !data) {
    return {
      success: false,
      message: error?.message || 'Não foi possível registrar a certidão.',
    };
  }

  revalidatePath('/admin/evangelizacao/antecedentes');
  return {
    success: true,
    message: 'Certidão registrada no histórico imutável com sucesso.',
  };
}
