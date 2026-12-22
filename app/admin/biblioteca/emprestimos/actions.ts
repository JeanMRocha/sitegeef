'use server';

import { unstable_cache } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { createServiceRoleClient } from '@/lib/supabase/service-role';
import { invalidateAdminBibliotecaCache } from '@/lib/admin/cache';
import { invalidateUserAreaCache } from '@/lib/areas/invalidate-user-area';
import { calculateRange } from '@/lib/admin/query-helpers';
import { requireModuleAccess } from '@/lib/auth/permissions';

async function loadEmprestimos(page = 1) {
  const supabase = createServiceRoleClient();
  const pageSize = 20;
  const { start, end } = calculateRange(page, pageSize);

  const { data, count, error } = await supabase
    .from('emprestimos')
    .select(
      `
      *,
      pessoas (nome, email),
      exemplares (codigo, obra:obras (titulo))
    `,
      { count: 'exact' }
    )
    .eq('status', 'em_aberto')
    .order('prazo_devolucao', { ascending: true })
    .range(start, end);

  if (error) return {
    emprestimos: [],
    total: 0,
    page,
    pageSize,
  };

  return {
    emprestimos: data || [],
    total: count || 0,
    page,
    pageSize,
  };
}

const getEmprestimosCached = unstable_cache(loadEmprestimos, ['admin-biblioteca-emprestimos-ativos'], {
  revalidate: 60,
  tags: ['admin-biblioteca'],
});

export async function getEmprestimos(page = 1) {
  await requireModuleAccess('pode_biblioteca', ['bibliotecario']);
  return getEmprestimosCached(page);
}

export async function getEmprestimoById(id: string) {
  await requireModuleAccess('pode_biblioteca', ['bibliotecario']);
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('emprestimos')
    .select(
      `
      *,
      pessoas (id, nome, email),
      exemplares (id, codigo, obra:obras (id, titulo))
    `
    )
    .eq('id', id)
    .single();

  if (error) return null;

  return data;
}

export async function getEmprestimoEventos(id: string) {
  await requireModuleAccess('pode_biblioteca', ['bibliotecario']);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('biblioteca_emprestimo_eventos')
    .select('id, tipo, dados_anteriores, dados_novos, ator_id, ocorrido_em')
    .eq('emprestimo_id', id)
    .order('ocorrido_em', { ascending: false });
  if (error) return [];
  return data ?? [];
}

export async function createEmprestimo(formData: {
  exemplar_id: string;
  pessoa_id: string;
  data_retirada?: string;
  prazo_devolucao: string;
}) {
  await requireModuleAccess('pode_biblioteca', ['bibliotecario']);
  const supabase = await createClient();
  const { data: emprestimo, error } = await supabase.rpc('library_create_loan', {
    p_exemplar_id: formData.exemplar_id,
    p_pessoa_id: formData.pessoa_id,
    p_prazo_devolucao: formData.prazo_devolucao,
    p_data_retirada: formData.data_retirada || new Date().toISOString().split('T')[0],
  });

  if (error) return null;

  invalidateAdminBibliotecaCache();
  invalidateUserAreaCache();
  return emprestimo;
}

export async function updateEmprestimo(
  id: string,
  formData: {
    prazo_devolucao?: string;
    observacao?: string;
  }
) {
  await requireModuleAccess('pode_biblioteca', ['bibliotecario']);
  const supabase = await createClient();
  const { error } = await supabase.rpc('library_renew_loan', {
    p_emprestimo_id: id,
    p_novo_prazo: formData.prazo_devolucao,
    p_observacao: formData.observacao || null,
  });
  if (error) return { success: false, message: error.message };

  invalidateAdminBibliotecaCache();
  invalidateUserAreaCache();
  return { success: true };
}

export async function getBibliotecaLoanRules() {
  await requireModuleAccess('pode_biblioteca', ['bibliotecario']);
  const supabase = await createClient();
  const { data } = await supabase.from('biblioteca_configuracoes').select('prazo_padrao_dias, max_renovacoes, exige_associacao_ativa').eq('id', true).single();
  const rules = data ?? { prazo_padrao_dias: 14, max_renovacoes: 1, exige_associacao_ativa: false };
  const dataRetirada = new Date().toISOString().slice(0, 10);
  const { data: prazoSugerido, error } = await supabase.rpc('library_calculate_due_date', {
    p_data_retirada: dataRetirada,
    p_dias: rules.prazo_padrao_dias,
  });
  if (error || !prazoSugerido) throw new Error('Não foi possível calcular o prazo com o calendário da Biblioteca.');
  return { ...rules, prazo_sugerido: prazoSugerido };
}

export async function devolverEmprestimo(id: string) {
  await requireModuleAccess('pode_biblioteca', ['bibliotecario']);
  const supabase = await createClient();
  const { error } = await supabase.rpc('library_return_loan', { p_emprestimo_id: id });
  if (error) return { success: false };

  invalidateAdminBibliotecaCache();
  invalidateUserAreaCache();
  return { success: true };
}

export async function getPessoasDisponiveis() {
  await requireModuleAccess('pode_biblioteca', ['bibliotecario']);
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('pessoas')
    .select('id, nome, email')
    .eq('status', 'ativo')
    .order('nome');

  if (error) return [];

  return data || [];
}

export async function getExemplaresdisponveisParaEmprestimo() {
  await requireModuleAccess('pode_biblioteca', ['bibliotecario']);
  const supabase = await createClient();

  const { data: statuses, error: statusError } = await (supabase as any).from('biblioteca_situacoes_exemplares')
    .select('codigo').eq('ativo', true).eq('impede_emprestimo', false).eq('controlado_circulacao', false);
  if (statusError || !statuses?.length) return [];
  const { data, error } = await supabase
    .from('exemplares')
    .select(
      `
      id, codigo,
      obra:obras (id, titulo, autor)
    `
    )
    .in('situacao', statuses.map((status: { codigo: string }) => status.codigo))
    .order('codigo');

  if (error) return [];

  return data || [];
}

async function loadHistoricoEmprestimos(page = 1) {
  const supabase = createServiceRoleClient();
  const pageSize = 20;
  const { start, end } = calculateRange(page, pageSize);

  const { data, count, error } = await supabase
    .from('emprestimos')
    .select(
      `
      *,
      pessoas (nome),
      exemplares (codigo, obra:obras (titulo))
    `,
      { count: 'exact' }
    )
    .eq('status', 'devolvido')
    .order('data_devolucao', { ascending: false })
    .range(start, end);

  if (error) return {
    historico: [],
    total: 0,
    page,
    pageSize,
  };

  return {
    historico: data || [],
    total: count || 0,
    page,
    pageSize,
  };
}

const getHistoricoEmprestimosCached = unstable_cache(
  loadHistoricoEmprestimos,
  ['admin-biblioteca-emprestimos-historico'],
  {
    revalidate: 60,
    tags: ['admin-biblioteca'],
  }
);

export async function getHistoricoEmprestimos(page = 1) {
  await requireModuleAccess('pode_biblioteca', ['bibliotecario']);
  return getHistoricoEmprestimosCached(page);
}
