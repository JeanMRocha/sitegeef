'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { invalidateUserAreaCache } from '@/lib/areas/invalidate-user-area';
import { applySearchFilter, calculateRange } from '@/lib/admin/query-helpers';
import { requireModuleAccess } from '@/lib/auth/permissions';
import { getBankingProvider } from '@/lib/financeiro/banking/provider-factory';
import { reaisToCents } from '@/lib/financeiro/banking/reconciliation';

export async function getProdutos(page = 1, search?: string) {
  await requireModuleAccess('pode_livraria', ['livraria']);
  const supabase = await createClient();
  const pageSize = 20;
  const { start, end } = calculateRange(page, pageSize);

  let query = supabase
    .from('produtos_livraria')
    .select('*', { count: 'exact' })
    .eq('ativo', true);

  query = applySearchFilter(query, search, ['titulo', 'autor']);

  const { data, count, error } = await query
    .order('titulo')
    .range(start, end);

  if (error) return {
    produtos: [],
    total: 0,
    page,
    pageSize,
  };

  return {
    produtos: data || [],
    total: count || 0,
    page,
    pageSize,
  };
}

export async function getProdutoById(id: string) {
  await requireModuleAccess('pode_livraria', ['livraria']);
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('produtos_livraria')
    .select(
      `
      *,
      livro:catalogo_livros (isbn),
      movimentos:movimentos_livraria (id, tipo, quantidade, valor_unit, forma_pagamento, data_criacao:criado_em, pessoas (nome))
    `
    )
    .eq('id', id)
    .single();

  if (error) return null;

  invalidateUserAreaCache();
  return data;
}

export async function createProduto(formData: {
  titulo: string;
  autor?: string;
  isbn?: string;
  categoria?: string;
  capa_url?: string;
  qtd_estoque?: number;
  estoque_minimo?: number;
  valor_custo?: number;
  valor_venda?: number;
}) {
  await requireModuleAccess('pode_livraria', ['livraria']);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('store_create_product', {
    p_titulo: formData.titulo,
    p_autor: formData.autor || null,
    p_categoria: formData.categoria || null,
    p_capa_url: formData.capa_url || null,
    p_qtd_estoque: formData.qtd_estoque ?? 0,
    p_estoque_minimo: formData.estoque_minimo ?? 2,
    p_valor_custo: formData.valor_custo ?? null,
    p_valor_venda: formData.valor_venda ?? null,
    p_isbn: formData.isbn || null,
  });

  if (error) return null;

  return data;
}

export async function updateProduto(
  id: string,
  formData: {
    titulo?: string;
    autor?: string;
    isbn?: string;
    categoria?: string;
    capa_url?: string;
    qtd_estoque?: number;
    estoque_minimo?: number;
    valor_custo?: number;
    valor_venda?: number;
    status?: string;
  }
) {
  await requireModuleAccess('pode_livraria', ['livraria']);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('store_update_product', {
    p_produto_id: id,
    p_titulo: formData.titulo ?? '',
    p_autor: formData.autor || null,
    p_categoria: formData.categoria || null,
    p_capa_url: formData.capa_url || null,
    p_qtd_estoque: formData.qtd_estoque ?? null,
    p_estoque_minimo: formData.estoque_minimo ?? null,
    p_valor_custo: formData.valor_custo ?? null,
    p_valor_venda: formData.valor_venda ?? null,
    p_isbn: formData.isbn || null,
  });

  if (error || data !== true) return { success: false };

  invalidateUserAreaCache();
  return { success: true };
}

export async function toggleProdutoStatus(id: string, ativo: boolean) {
  await requireModuleAccess('pode_livraria', ['livraria']);
  const supabase = await createClient();

  const { error } = await supabase
    .from('produtos_livraria')
    .update({ ativo })
    .eq('id', id);

  if (error) return { success: false };

  invalidateUserAreaCache();
  return { success: true };
}

export async function registrarMovimento(formData: {
  produto_id: string;
  pessoa_id?: string;
  tipo: string;
  quantidade: number;
  valor_unit?: number;
  valor_total?: number;
  forma_pagamento?: string;
  status_pagamento?: string;
  observacao?: string;
}) {
  await requireModuleAccess('pode_livraria', ['livraria']);
  const supabase = await createClient();
  const { data: movimento, error } = await supabase.rpc('store_register_movement', {
    p_produto_id: formData.produto_id,
    p_pessoa_id: formData.pessoa_id || null,
    p_tipo: formData.tipo,
    p_quantidade: formData.quantidade,
    p_valor_unit: formData.valor_unit ?? null,
    p_valor_total: formData.valor_total ?? null,
    p_forma_pagamento: formData.forma_pagamento || null,
    p_status_pagamento: formData.status_pagamento || null,
    p_observacao: formData.observacao || null,
  });

  if (error) return null;

  invalidateUserAreaCache();
  return movimento;
}

export async function getPessoasDisponiveis() {
  await requireModuleAccess('pode_livraria', ['livraria']);
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('pessoas')
    .select('id, nome, email')
    .eq('status', 'ativo')
    .order('nome');

  if (error) return [];

  return data || [];
}

export async function getRelatorioVendas(mes: number, ano: number) {
  await requireModuleAccess('pode_livraria', ['livraria']);
  const supabase = await createClient();

  const dataInicio = `${ano}-${String(mes).padStart(2, '0')}-01`;
  const dataFim = new Date(ano, mes, 0).toISOString().split('T')[0];

  const { data, error } = await supabase
    .from('movimentos_livraria')
    .select(
      `
      *,
      produtos_livraria (titulo, valor_venda)
    `
    )
    .eq('tipo', 'venda')
    .gte('criado_em', `${dataInicio}T00:00:00`)
    .lte('criado_em', `${dataFim}T23:59:59`)
    .order('criado_em', { ascending: false });

  if (error) return [];

  return data || [];
}

export async function getVendasPendentes() {
  await requireModuleAccess('pode_livraria', ['livraria']);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('movimentos_livraria')
    .select(
      'id, quantidade, valor_total, criado_em, pessoas(nome), produtos_livraria(titulo), cobrancas_pix:livraria_cobrancas_pix(id, txid, copia_e_cola, status, expira_em)',
    )
    .eq('tipo', 'venda')
    .eq('status_pagamento', 'pendente')
    .order('criado_em', { ascending: true });
  if (error) return [];
  return data ?? [];
}

export async function receberVendaPendente(movimentoId: string, formaPagamento: string) {
  await requireModuleAccess('pode_livraria', ['livraria']);
  const allowedMethods = ['dinheiro', 'pix', 'cartao_credito', 'cartao_debito', 'cheque', 'transferencia'];
  if (!allowedMethods.includes(formaPagamento)) return { success: false };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('store_receive_pending_sale', {
    p_movimento_id: movimentoId,
    p_forma_pagamento: formaPagamento,
  });
  if (error || data !== true) return { success: false };
  invalidateUserAreaCache();
  revalidatePath('/admin/livraria');
  revalidatePath('/admin/livraria/vendas-pendentes');
  revalidatePath('/admin/financeiro');
  return { success: true };
}

export async function gerarPixVendaPendente(movimentoId: string) {
  await requireModuleAccess('pode_livraria', ['livraria']);
  if (!movimentoId) {
    return { success: false, message: 'Venda inválida.' };
  }

  const provider = getBankingProvider();
  if (!provider.isConfigured()) {
    return {
      success: false,
      message: 'Provedor Stone OpenBank não está configurado no ambiente.',
    };
  }

  const supabase = await createClient();
  const { data: sale, error: saleError } = await supabase
    .from('movimentos_livraria')
    .select('id, tipo, status_pagamento, valor_total, produtos_livraria(titulo)')
    .eq('id', movimentoId)
    .single();

  if (saleError || !sale || sale.tipo !== 'venda' || sale.status_pagamento !== 'pendente') {
    return { success: false, message: 'Venda pendente não encontrada.' };
  }

  const totalReais = Number(sale.valor_total ?? 0);
  if (!Number.isFinite(totalReais) || totalReais <= 0) {
    return { success: false, message: 'A venda precisa ter valor total positivo para gerar Pix.' };
  }

  const product = Array.isArray(sale.produtos_livraria) ? sale.produtos_livraria[0] : sale.produtos_livraria;
  try {
    const charge = await provider.createPixCharge({
      movementId: sale.id,
      amountCents: reaisToCents(totalReais),
      description: `Venda Livraria GEEF: ${product?.titulo ?? 'Livro'}`,
    });

    const { error } = await supabase.rpc('store_create_pix_charge', {
      p_movimento_livraria_id: sale.id,
      p_txid: charge.txid,
      p_copia_e_cola: charge.copyPasteCode,
      p_expira_em: charge.expiresAt,
      p_provedor: charge.provider,
    });

    if (error) {
      return { success: false, message: error.message || 'Não foi possível registrar a cobrança Pix.' };
    }

    revalidatePath('/admin/livraria/vendas-pendentes');
    return {
      success: true,
      message: `Cobrança Pix Stone gerada (txid: ${charge.txid}).`,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Falha ao gerar cobrança Pix Stone.';
    return { success: false, message };
  }
}

export async function confirmarPixVendaSandbox(txid: string) {
  await requireModuleAccess('pode_livraria', ['livraria']);
  const provider = getBankingProvider();
  if (provider.getMode() !== 'mock') {
    return {
      success: false,
      message: 'A confirmação simulada só é permitida em modo sandbox/mock.',
    };
  }
  if (!txid.trim()) {
    return { success: false, message: 'txid Pix inválido.' };
  }

  const supabase = await createClient();
  const { data: charge, error: chargeError } = await supabase
    .from('livraria_cobrancas_pix')
    .select('txid, valor')
    .eq('txid', txid.trim())
    .single();

  if (chargeError || !charge) {
    return { success: false, message: 'Cobrança Pix não encontrada.' };
  }

  const { data, error } = await supabase.rpc('store_confirm_pix_payment', {
    p_txid: charge.txid,
    p_end_to_end_id: `E16501555SANDBOX${charge.txid.slice(-12)}`,
    p_valor_pago: Number(charge.valor),
    p_transacao_externa_id: `MOCK-PIX-${charge.txid}`,
  });

  if (error || data !== true) {
    return {
      success: false,
      message: error?.message || 'Não foi possível confirmar o Pix sandbox.',
    };
  }

  invalidateUserAreaCache();
  revalidatePath('/admin/livraria');
  revalidatePath('/admin/livraria/vendas-pendentes');
  revalidatePath('/admin/financeiro');
  revalidatePath('/admin/financeiro/conciliacao');
  return {
    success: true,
    message: 'Pagamento Pix sandbox confirmado, baixado na Livraria e enviado ao razão financeiro.',
  };
}
