'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { applyDateRangeFilter } from '@/lib/admin/query-helpers';
import { requireModuleAccess } from '@/lib/auth/permissions';
import { invalidateUserAreaCache } from '@/lib/areas/invalidate-user-area';
import { isFinanceOriginFilter } from '@/lib/financeiro/origem-movimento';

export async function getPlanoContas(status?: string) {
  await requireModuleAccess('pode_financeiro', ['financeiro']);
  const supabase = await createClient();

  let query = supabase
    .from('plano_contas')
    .select('*')
    .order('tipo, codigo');

  if (status) {
    query = query.eq('status', status);
  }

  const { data, error } = await query;

  if (error) return [];

  return data || [];
}

export async function getContaById(id: string) {
  await requireModuleAccess('pode_financeiro', ['financeiro']);
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('plano_contas')
    .select('*')
    .eq('id', id)
    .single();

  if (error) return null;

  return data;
}

export async function createConta(formData: {
  codigo: string;
  nome: string;
  tipo: string;
}) {
  await requireModuleAccess('pode_financeiro', ['financeiro']);
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('plano_contas')
    .insert([formData])
    .select()
    .single();

  if (error) return null;

  return data;
}

export async function updateConta(
  id: string,
  formData: {
    codigo?: string;
    nome?: string;
    tipo?: string;
    status?: string;
  }
) {
  await requireModuleAccess('pode_financeiro', ['financeiro']);
  const supabase = await createClient();

  const { error } = await supabase
    .from('plano_contas')
    .update(formData)
    .eq('id', id);

  if (error) return { success: false };

  return { success: true };
}

export async function toggleContaStatus(id: string, ativo: boolean) {
  await requireModuleAccess('pode_financeiro', ['financeiro']);
  const supabase = await createClient();

  const { error } = await supabase
    .from('plano_contas')
    .update({ status: ativo ? 'inativo' : 'ativo' })
    .eq('id', id);

  if (error) return { success: false };

  return { success: true };
}

// Centros de Custo
export async function getCentrosCusto(ativo?: boolean) {
  await requireModuleAccess('pode_financeiro', ['financeiro']);
  const supabase = await createClient();

  let query = supabase
    .from('centros_custo')
    .select('*')
    .order('nome');

  if (ativo !== undefined) {
    query = query.eq('ativo', ativo);
  }

  const { data, error } = await query;

  if (error) return [];

  return data || [];
}

export async function getLivrariaFinanceiroConfig() {
  await requireModuleAccess('pode_financeiro', ['financeiro']);
  const supabase = await createClient();
  const { data, error } = await supabase.from('livraria_financeiro_configuracoes').select('conta_receita_id, centro_custo_id').eq('id', true).maybeSingle();
  if (error) throw new Error('Não foi possível carregar a integração da Livraria.');
  return data;
}

export async function saveLivrariaFinanceiroConfig(contaId: string, centroCustoId?: string) {
  await requireModuleAccess('pode_financeiro', ['financeiro']);
  if (!contaId) throw new Error('Selecione uma conta de receita.');
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('finance_configure_livraria', {
    p_conta_receita_id: contaId,
    p_centro_custo_id: centroCustoId || null,
  });
  if (error || data !== true) throw new Error('Não foi possível salvar o mapeamento contábil da Livraria.');
  revalidatePath('/admin/financeiro');
  revalidatePath('/admin/financeiro/configuracoes/livraria');
  revalidatePath('/admin/financeiro/lancamentos');
}

export async function getBibliotecaFinanceiroConfig() {
  await requireModuleAccess('pode_financeiro', ['financeiro']);
  const supabase = await createClient();
  const { data, error } = await supabase.from('biblioteca_financeiro_configuracoes').select('conta_receita_id, centro_custo_id, conta_despesa_aquisicao_id, centro_custo_aquisicao_id').eq('id', true).maybeSingle();
  if (error) throw new Error('Não foi possível carregar a integração de multas da Biblioteca.');
  return data;
}

export async function saveBibliotecaAcquisitionFinanceConfig(accountId: string, costCenterId?: string) {
  await requireModuleAccess('pode_financeiro', ['financeiro']);
  if (!accountId) throw new Error('Selecione uma conta de despesa.');
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('finance_configure_biblioteca_aquisicoes', {
    p_conta_despesa_id: accountId,
    p_centro_custo_id: costCenterId || null,
  });
  if (error || data !== true) throw new Error('Não foi possível salvar a integração das aquisições da Biblioteca.');
  revalidatePath('/admin/financeiro');
  revalidatePath('/admin/financeiro/configuracoes/biblioteca');
  revalidatePath('/admin/financeiro/aquisicoes-biblioteca');
}

export async function getBibliotecaAcquisitionsFinance() {
  await requireModuleAccess('pode_financeiro', ['financeiro']);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('finance_listar_aquisicoes_biblioteca');
  if (error) throw new Error('Não foi possível carregar os pagamentos de aquisições da Biblioteca.');
  return data ?? [];
}

export async function getBibliotecaAcquisitionBudgets() {
  await requireModuleAccess('pode_financeiro', ['financeiro']);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('finance_listar_orcamentos_biblioteca');
  if (error) throw new Error('Não foi possível carregar os orçamentos de aquisições da Biblioteca.');
  return data ?? [];
}

export async function saveBibliotecaAcquisitionBudget(formData: FormData) {
  await requireModuleAccess('pode_financeiro', ['financeiro']);
  const id = String(formData.get('orcamento_id') ?? '').trim() || null;
  const name = String(formData.get('nome') ?? '').trim();
  const startDate = String(formData.get('periodo_inicio') ?? '').trim();
  const endDate = String(formData.get('periodo_fim') ?? '').trim();
  const amountText = String(formData.get('limite') ?? '').trim();
  const costCenterId = String(formData.get('centro_custo_id') ?? '').trim() || null;
  const parsedAmount = Number(amountText);
  const dateIsValid = (value: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const parsed = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
  };
  if (id && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)
    || name.length < 2 || name.length > 120 || !dateIsValid(startDate) || !dateIsValid(endDate)
    || endDate < startDate || !Number.isFinite(parsedAmount) || parsedAmount <= 0 || parsedAmount > 9999999999.99) {
    throw new Error('Preencha nome, período e limite do orçamento corretamente.');
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc('finance_orcamento_biblioteca_salvar', {
    p_id: id,
    p_nome: name,
    p_periodo_inicio: startDate,
    p_periodo_fim: endDate,
    p_limite: parsedAmount,
    p_centro_custo_id: costCenterId,
  });
  if (error) throw new Error('Não foi possível salvar o orçamento. Confira sobreposição, compromissos e saldo utilizado.');
  revalidatePath('/admin/financeiro/orcamentos-biblioteca');
  revalidatePath('/admin/financeiro/aquisicoes-biblioteca');
  revalidatePath('/admin/biblioteca/aquisicoes');
}

export async function deactivateBibliotecaAcquisitionBudget(formData: FormData) {
  await requireModuleAccess('pode_financeiro', ['financeiro']);
  const id = String(formData.get('orcamento_id') ?? '').trim();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    throw new Error('Orçamento inválido.');
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('finance_orcamento_biblioteca_desativar', { p_id: id });
  if (error || data !== true) throw new Error('Não foi possível desativar o orçamento.');
  revalidatePath('/admin/financeiro/orcamentos-biblioteca');
  revalidatePath('/admin/financeiro/aquisicoes-biblioteca');
  revalidatePath('/admin/biblioteca/aquisicoes');
}

export async function registerBibliotecaAcquisitionPayment(formData: FormData) {
  await requireModuleAccess('pode_financeiro', ['financeiro']);
  const orderId = String(formData.get('pedido_id') ?? '');
  const amountText = String(formData.get('valor') ?? '').trim().replace(',', '.');
  const date = String(formData.get('data_pagamento') ?? '');
  const method = String(formData.get('forma_pagamento') ?? '');
  const idempotencyKey = String(formData.get('chave_idempotencia') ?? '');
  const reference = String(formData.get('referencia') ?? '').trim();
  const observation = String(formData.get('observacao') ?? '').trim();
  const parsedDate = new Date(`${date}T00:00:00Z`);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(orderId)
    || !/^\d{1,8}(?:\.\d{1,2})?$/.test(amountText)
    || !/^\d{4}-\d{2}-\d{2}$/.test(date)
    || Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== date
    || !['dinheiro', 'pix', 'cartao_credito', 'cartao_debito', 'cheque', 'transferencia'].includes(method)
    || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(idempotencyKey)
    || reference.length > 100 || observation.length > 1000) throw new Error('Preencha os dados do pagamento corretamente.');
  const supabase = await createClient();
  const { error } = await supabase.rpc('biblioteca_registrar_pagamento_aquisicao', {
    p_pedido_id: orderId,
    p_valor: Number(amountText),
    p_data_pagamento: date,
    p_forma_pagamento: method,
    p_chave_idempotencia: idempotencyKey,
    p_referencia: reference || null,
    p_observacao: observation || null,
  });
  if (error) throw new Error('Não foi possível registrar o pagamento da aquisição. Confira o saldo aprovado e a integração financeira.');
  revalidatePath('/admin/financeiro/aquisicoes-biblioteca');
  revalidatePath('/admin/financeiro/lancamentos');
  revalidatePath('/admin/financeiro');
}

export async function saveBibliotecaFinanceiroConfig(contaId: string, centroCustoId?: string) {
  await requireModuleAccess('pode_financeiro', ['financeiro']);
  if (!contaId) throw new Error('Selecione uma conta de receita.');
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('finance_configure_biblioteca_multas', {
    p_conta_receita_id: contaId,
    p_centro_custo_id: centroCustoId || null,
  });
  if (error || data !== true) throw new Error('Não foi possível salvar o mapeamento financeiro das multas.');
  revalidatePath('/admin/financeiro');
  revalidatePath('/admin/financeiro/configuracoes/biblioteca');
  revalidatePath('/admin/financeiro/multas-biblioteca');
}

export async function getBibliotecaMultasPendentes() {
  await requireModuleAccess('pode_financeiro', ['financeiro']);
  const supabase = await createClient();
  const { data, error } = await supabase.from('biblioteca_multas')
    .select('id, emprestimo_id, pessoa_id, dias_atraso, valor_diario, valor_total, criada_em, biblioteca_multa_pagamentos(id,valor,forma_pagamento,registrado_em), pessoas(nome)')
    .eq('status', 'pendente').order('criada_em');
  if (error) return [];
  return data ?? [];
}

export async function registrarPagamentoMultaBiblioteca(
  multaId: string,
  valor: string,
  formaPagamento: string,
  chaveIdempotencia: string,
) {
  await requireModuleAccess('pode_financeiro', ['financeiro']);
  const amountParts = valor.trim().replace(',', '.').match(/^(\d{1,8})(?:\.(\d{1,2}))?$/);
  const cents = amountParts
    ? Number(amountParts[1]) * 100 + Number((amountParts[2] ?? '').padEnd(2, '0'))
    : 0;
  const parsedValue = cents / 100;
  if (!Number.isSafeInteger(cents) || cents <= 0
    || !['dinheiro', 'pix', 'cartao_credito', 'cartao_debito', 'cheque', 'transferencia'].includes(formaPagamento)
    || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(chaveIdempotencia)) return { success: false };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('biblioteca_registrar_pagamento_parcial_multa', {
    p_multa_id: multaId,
    p_valor: parsedValue,
    p_forma_pagamento: formaPagamento,
    p_chave_idempotencia: chaveIdempotencia,
  });
  if (error || data !== true) return { success: false };
  revalidatePath('/admin/financeiro');
  revalidatePath('/admin/financeiro/multas-biblioteca');
  revalidatePath('/admin/biblioteca');
  revalidatePath('/admin/biblioteca/multas');
  revalidatePath('/admin/biblioteca/relatorios');
  invalidateUserAreaCache();
  return { success: true };
}

export async function getCentroCustoById(id: string) {
  await requireModuleAccess('pode_financeiro', ['financeiro']);
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('centros_custo')
    .select('*')
    .eq('id', id)
    .single();

  if (error) return null;

  return data;
}

export async function createCentroCusto(formData: {
  nome: string;
}) {
  await requireModuleAccess('pode_financeiro', ['financeiro']);
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('centros_custo')
    .insert([formData])
    .select()
    .single();

  if (error) return null;

  return data;
}

export async function updateCentroCusto(
  id: string,
  formData: {
    nome?: string;
    ativo?: boolean;
  }
) {
  await requireModuleAccess('pode_financeiro', ['financeiro']);
  const supabase = await createClient();

  const { error } = await supabase
    .from('centros_custo')
    .update(formData)
    .eq('id', id);

  if (error) return { success: false };

  return { success: true };
}

export async function toggleCentroCustoStatus(id: string, ativo: boolean) {
  await requireModuleAccess('pode_financeiro', ['financeiro']);
  const supabase = await createClient();

  const { error } = await supabase
    .from('centros_custo')
    .update({ ativo: !ativo })
    .eq('id', id);

  if (error) return { success: false };

  return { success: true };
}

// Movimentos Financeiros
export async function getMovimentosFinanceiros(mes?: number, ano?: number, origem?: string) {
  await requireModuleAccess('pode_financeiro', ['financeiro']);
  if (origem && !isFinanceOriginFilter(origem)) return [];
  const supabase = await createClient();

  let query = supabase
    .from('movimentos_financeiros')
    .select(`
      *,
      plano_contas (codigo, nome, tipo),
      centros_custo (nome),
      pessoas (nome)
    `)
    .order('data', { ascending: false });

  if (mes && ano) {
    const dataInicio = `${ano}-${String(mes).padStart(2, '0')}-01`;
    const dataFim = new Date(ano, mes, 0).toISOString().split('T')[0];
    query = applyDateRangeFilter(query, 'data', dataInicio, dataFim);
  }

  if (origem === 'manual') query = query.is('origem_id', null);
  else if (origem && origem !== 'todos') query = query.eq('origem_modulo', origem);

  const { data, error } = await query;

  if (error) return [];

  return data || [];
}

export async function getMovimentoById(id: string) {
  await requireModuleAccess('pode_financeiro', ['financeiro']);
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('movimentos_financeiros')
    .select(`
      *,
      plano_contas (id, codigo, nome, tipo),
      centros_custo (id, nome),
      pessoas (id, nome)
    `)
    .eq('id', id)
    .single();

  if (error) return null;

  return data;
}

export async function createMovimento(formData: {
  tipo: string;
  conta_id: string;
  categoria: string;
  descricao: string;
  valor: number;
  data: string;
  centro_custo_id?: string;
  pessoa_id?: string;
  comprovante_url?: string;
}) {
  await requireModuleAccess('pode_financeiro', ['financeiro']);
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  const { data, error } = await supabase
    .from('movimentos_financeiros')
    .insert([
      {
        ...formData,
        lancado_por: user?.id,
      },
    ])
    .select()
    .single();

  if (error) return null;

  return data;
}

export async function updateMovimento(
  id: string,
  formData: {
    tipo?: string;
    conta_id?: string;
    categoria?: string;
    descricao?: string;
    valor?: number;
    data?: string;
    centro_custo_id?: string;
    pessoa_id?: string;
    comprovante_url?: string;
  }
) {
  await requireModuleAccess('pode_financeiro', ['financeiro']);
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('movimentos_financeiros')
    .update(formData)
    .eq('id', id)
    .is('origem_id', null)
    .select('id')
    .maybeSingle();

  if (error || !data) return { success: false };

  return { success: true };
}

export async function deleteMovimento(id: string) {
  await requireModuleAccess('pode_financeiro', ['financeiro']);
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('movimentos_financeiros')
    .delete()
    .eq('id', id)
    .is('origem_id', null)
    .select('id')
    .maybeSingle();

  if (error || !data) return { success: false };

  return { success: true };
}

// DRE - Demonstração de Resultado
export async function getRelatorioFinanceiro(mes: number, ano: number) {
  await requireModuleAccess('pode_financeiro', ['financeiro']);
  const supabase = await createClient();

  const dataInicio = `${ano}-${String(mes).padStart(2, '0')}-01`;
  const dataFim = new Date(ano, mes, 0).toISOString().split('T')[0];

  const { data, error } = await supabase
    .from('movimentos_financeiros')
    .select(`
      *,
      plano_contas (tipo),
      centros_custo (nome)
    `)
    .gte('data', dataInicio)
    .lte('data', dataFim)
    .order('data');

  if (error) return [];

  return data || [];
}

export async function getSaldoMes(mes: number, ano: number) {
  await requireModuleAccess('pode_financeiro', ['financeiro']);
  const supabase = await createClient();

  const dataInicio = `${ano}-${String(mes).padStart(2, '0')}-01`;
  const dataFim = new Date(ano, mes, 0).toISOString().split('T')[0];

  const { data, error } = await supabase
    .from('movimentos_financeiros')
    .select('tipo, valor')
    .gte('data', dataInicio)
    .lte('data', dataFim);

  if (error) return {
    entradas: 0,
    saidas: 0,
    saldo: 0,
  };

  const movimentos = data || [];
  const entradas = movimentos
    .filter((m: any) => m.tipo === 'entrada')
    .reduce((sum: number, m: any) => sum + m.valor, 0);
  const saidas = movimentos
    .filter((m: any) => m.tipo === 'saida')
    .reduce((sum: number, m: any) => sum + m.valor, 0);

  return {
    entradas,
    saidas,
    saldo: entradas - saidas,
  };
}
