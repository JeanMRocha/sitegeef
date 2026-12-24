'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { requireModuleAccess } from '@/lib/auth/permissions';

export async function getFichasReuniaoData() {
  await requireModuleAccess('pode_escalas', ['administrador', 'diretoria', 'coord_passe']);
  const supabase = await createClient();

  const [fichasRes, palestrantesRes] = await Promise.all([
    supabase
      .from('fichas_reuniao_publica')
      .select('*')
      .order('data_reuniao', { ascending: false })
      .limit(120),
    supabase
      .from('palestrantes')
      .select('id, nome, origem_tipo, instituicao, cidade')
      .eq('ativo', true)
      .order('nome'),
  ]);

  return {
    fichas: fichasRes.data ?? [],
    palestrantes: palestrantesRes.data ?? [],
  };
}

export async function salvarFichaReuniao(payload: {
  data_reuniao: string;
  tipo_evento: string;
  palestrante_id?: string;
  orador_nome?: string;
  orador_origem_tipo?: string;
  orador_instituicao?: string;
  orador_cidade?: string;
  tema: string;
  resumo?: string;
  youtube_url?: string;
  num_participantes: number;
  num_passes: number;
  num_criancas: number;
  recepcao_nome?: string;
  dirigente_nome?: string;
  apoio_nome?: string;
  paginista_nome?: string;
  prece_inicial_nome?: string;
  prece_final_nome?: string;
  observacoes?: string;
}) {
  await requireModuleAccess('pode_escalas', ['administrador', 'diretoria', 'coord_passe']);
  const supabase = await createClient();

  const { data, error } = await supabase.rpc('reuniao_salvar_ficha', {
    p_data_reuniao: payload.data_reuniao,
    p_tema: payload.tema,
    p_tipo_evento: payload.tipo_evento || 'reuniao_publica',
    p_palestrante_id: payload.palestrante_id || null,
    p_orador_nome: payload.orador_nome || null,
    p_orador_origem_tipo: payload.orador_origem_tipo || 'externo',
    p_orador_instituicao: payload.orador_instituicao || null,
    p_orador_cidade: payload.orador_cidade || null,
    p_resumo: payload.resumo || null,
    p_youtube_url: payload.youtube_url || null,
    p_num_participantes: payload.num_participantes,
    p_num_passes: payload.num_passes,
    p_num_criancas: payload.num_criancas,
    p_recepcao_nome: payload.recepcao_nome || null,
    p_dirigente_nome: payload.dirigente_nome || null,
    p_apoio_nome: payload.apoio_nome || null,
    p_paginista_nome: payload.paginista_nome || null,
    p_prece_inicial_nome: payload.prece_inicial_nome || null,
    p_prece_final_nome: payload.prece_final_nome || null,
    p_observacoes: payload.observacoes || null,
  });

  if (error || !data) {
    return {
      success: false,
      message: error?.message || 'Não foi possível salvar a ficha da reunião.',
    };
  }

  revalidatePath('/admin/reuniao-publica/fichas');
  revalidatePath('/admin/palestrantes');
  return {
    success: true,
    message: 'Ficha de reunião registrada na memória histórica da casa.',
  };
}
