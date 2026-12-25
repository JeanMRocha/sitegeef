'use server';

import { revalidatePath, unstable_cache } from 'next/cache';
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
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
  return getEmprestimosCached(page);
}

export async function getEmprestimoById(id: string) {
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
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

export async function getEmprestimoComprovante(id: string) {
  try {
    await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
  } catch {
    await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('emprestimos')
    .select('id, data_retirada, prazo_devolucao, data_devolucao, status, pessoas(nome), exemplares(codigo, obra:obras(titulo, autor))')
    .eq('id', id)
    .single();

  if (error) return null;
  return data;
}

export async function getEmprestimoEventos(id: string) {
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('biblioteca_emprestimo_eventos')
    .select('id, tipo, dados_anteriores, dados_novos, ator_id, ocorrido_em')
    .eq('emprestimo_id', id)
    .order('ocorrido_em', { ascending: false });
  if (error) return [];
  return data ?? [];
}

export async function getEmprestimoReconciliacoes(id: string) {
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
  const supabase = await createClient();
  const { data, error } = await (supabase as any).from('biblioteca_emprestimo_reconciliacoes')
    .select('id, categoria, resumo, detalhes, estado, criado_por, criado_em, resolvido_por, resolvido_em, resolucao')
    .eq('emprestimo_id', id)
    .order('criado_em', { ascending: false })
    .order('id', { ascending: false });
  if (error) return [];
  return data ?? [];
}

export async function abrirReconciliacaoEmprestimo(input: {
  emprestimoId: string;
  categoria: string;
  resumo: string;
  detalhes: string;
}) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  const supabase = await createClient();
  const { error } = await supabase.rpc('biblioteca_abrir_reconciliacao_emprestimo', {
    p_emprestimo_id: input.emprestimoId,
    p_categoria: input.categoria,
    p_resumo: input.resumo,
    p_detalhes: input.detalhes,
  });
  if (!error) revalidatePath(`/admin/biblioteca/emprestimos/${input.emprestimoId}`);
  return { success: !error };
}

export async function resolverReconciliacaoEmprestimo(input: {
  emprestimoId: string;
  reconciliacaoId: string;
  resolucao: string;
}) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('biblioteca_resolver_reconciliacao_emprestimo', {
    p_reconciliacao_id: input.reconciliacaoId,
    p_resolucao: input.resolucao,
  });
  if (!error && data) revalidatePath(`/admin/biblioteca/emprestimos/${input.emprestimoId}`);
  return { success: !error && data === true };
}

export async function createEmprestimo(formData: {
  exemplar_id: string;
  pessoa_id: string;
  data_retirada?: string;
  prazo_devolucao?: string;
}) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  const supabase = await createClient();
  const retirada = formData.data_retirada || new Date().toISOString().slice(0, 10);
  let prazoDevolucao = formData.prazo_devolucao || '';
  if (!prazoDevolucao) {
    const { data: politica, error: policyError } = await supabase.rpc('biblioteca_resolver_regras_circulacao', {
      p_pessoa_id: formData.pessoa_id,
      p_exemplar_id: formData.exemplar_id,
      p_data: retirada,
    });
    const dias = (politica as Array<{ prazo_dias: number }> | null)?.[0]?.prazo_dias;
    if (policyError || !dias) return null;
    const { data: calculado, error: dateError } = await supabase.rpc('library_calculate_due_date', {
      p_data_retirada: retirada,
      p_dias: dias,
    });
    if (dateError || !calculado) return null;
    prazoDevolucao = calculado as string;
  }
  const { data: emprestimo, error } = await supabase.rpc('library_create_loan', {
    p_exemplar_id: formData.exemplar_id,
    p_pessoa_id: formData.pessoa_id,
    p_prazo_devolucao: prazoDevolucao,
    p_data_retirada: retirada,
  });

  if (error) return null;

  invalidateAdminBibliotecaCache();
  invalidateUserAreaCache();
  return emprestimo;
}

export async function getEffectiveBibliotecaLoanRules(pessoaId: string, exemplarId: string, data?: string) {
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
  const supabase = await createClient();
  const { data: result, error } = await supabase.rpc('biblioteca_resolver_regras_circulacao', {
    p_pessoa_id: pessoaId,
    p_exemplar_id: exemplarId,
    p_data: data || new Date().toISOString().slice(0, 10),
  });
  if (error) throw new Error('Não foi possível resolver a regra de circulação.');
  return (result as Array<{ prazo_dias: number; max_renovacoes: number; limite_emprestimos_pessoa: number; regra_id: string | null }> | null)?.[0] ?? null;
}

export async function getBibliotecaLoanRules() {
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('biblioteca_configuracoes')
    .select('prazo_padrao_dias, max_renovacoes, limite_emprestimos_pessoa, exige_associacao_ativa')
    .eq('id', true)
    .single();
  if (error || !data) throw new Error('Não foi possível carregar os padrões gerais da Biblioteca.');
  return data;
}

export async function updateEmprestimo(
  id: string,
  formData: {
    prazo_devolucao?: string;
    observacao?: string;
  }
) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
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

export async function devolverEmprestimo(id: string) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  const supabase = await createClient();
  const { error } = await supabase.rpc('library_return_loan', { p_emprestimo_id: id });
  if (error) return { success: false };

  invalidateAdminBibliotecaCache();
  invalidateUserAreaCache();
  return { success: true };
}

export async function devolverEmprestimoPorCodigo(codigo: string) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  const normalizedCode = codigo.trim().slice(0, 120);
  if (!normalizedCode || /[\u0000-\u001f\u007f]/.test(normalizedCode)) {
    return { success: false, message: 'Informe um código de exemplar válido.' };
  }

  const service = createServiceRoleClient();
  const { data: copies, error: copyError } = await service
    .from('exemplares')
    .select('id')
    .eq('codigo', normalizedCode)
    .limit(2);
  if (copyError) return { success: false, message: 'Não foi possível localizar o exemplar.' };
  if (!copies?.length) return { success: false, message: 'Nenhum exemplar corresponde a esse código.' };
  if (copies.length > 1) return { success: false, message: 'O código está duplicado no catálogo. Peça à equipe para corrigir o cadastro.' };

  const { data: loans, error: loanError } = await service
    .from('emprestimos')
    .select('id')
    .eq('exemplar_id', copies[0].id)
    .eq('status', 'em_aberto')
    .limit(2);
  if (loanError) return { success: false, message: 'Não foi possível localizar o empréstimo ativo.' };
  if (!loans?.length) return { success: false, message: 'Este exemplar não tem empréstimo em aberto.' };
  if (loans.length > 1) return { success: false, message: 'Há mais de um empréstimo em aberto para este exemplar. Peça à equipe para conferir os registros.' };

  const supabase = await createClient();
  const { error } = await supabase.rpc('library_return_loan', { p_emprestimo_id: loans[0].id });
  if (error) return { success: false, message: 'Não foi possível registrar a devolução. O empréstimo pode ter sido atualizado por outra pessoa.' };

  invalidateAdminBibliotecaCache();
  invalidateUserAreaCache();
  return { success: true, message: 'Devolução registrada.', emprestimoId: loans[0].id };
}

export async function getPessoasDisponiveis() {
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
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
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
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
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
  return getHistoricoEmprestimosCached(page);
}
