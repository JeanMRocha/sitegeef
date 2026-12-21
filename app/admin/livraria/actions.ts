'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { invalidateUserAreaCache } from '@/lib/areas/invalidate-user-area';
import { applySearchFilter, calculateRange } from '@/lib/admin/query-helpers';
import { requireModuleAccess } from '@/lib/auth/permissions';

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
    .select('id, quantidade, valor_total, criado_em, pessoas(nome), produtos_livraria(titulo)')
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
