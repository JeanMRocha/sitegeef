'use server';

import { revalidatePath } from 'next/cache';
import { requireAdministrator, requireModuleAccess } from '@/lib/auth/permissions';
import { createClient } from '@/lib/supabase/server';

const route = '/admin/biblioteca/aquisicoes';

export async function getAcquisitionOrders() {
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
  const supabase = await createClient();
  const [{ data: orders, error }, { data: suppliers, error: suppliersError }, { data: works, error: worksError }, { data: settings, error: settingsError }, { data: approvalTiers, error: approvalTiersError }] = await Promise.all([
    (supabase as any).from('biblioteca_pedidos_aquisicao')
      .select('id,numero,fornecedor_id,status,observacao,criado_em,solicitado_em,aprovado_em,biblioteca_fornecedores(nome),biblioteca_itens_pedido_aquisicao(id,obra_id,quantidade_solicitada,quantidade_recebida,preco_unitario,obras(titulo)),biblioteca_pedido_aquisicao_eventos(acao,motivo,realizado_em),biblioteca_cotacoes_aquisicao(id,fornecedor_id,validade,frete,observacao,selecionada,registrada_em,biblioteca_fornecedores(nome),biblioteca_itens_cotacao_aquisicao(item_pedido_id,preco_unitario))')
      .order('criado_em', { ascending: false }).limit(500),
    (supabase as any).from('biblioteca_fornecedores').select('id,nome').eq('ativo', true).order('nome').limit(1000),
    (supabase as any).from('obras').select('id,titulo,isbn').eq('ativo', true).order('titulo').limit(5000),
    (supabase as any).from('biblioteca_configuracoes').select('minimo_cotacoes_aquisicao').eq('id', true).single(),
    (supabase as any).from('biblioteca_aquisicao_alcadas').select('id,nome,limite_maximo,permission_key,ativo').order('limite_maximo'),
  ]);
  if (error || suppliersError || worksError || settingsError || approvalTiersError) throw new Error('Não foi possível carregar os pedidos de aquisição.');
  return { orders: orders ?? [], suppliers: suppliers ?? [], works: works ?? [], minimumQuotes: settings.minimo_cotacoes_aquisicao ?? 0, approvalTiers: approvalTiers ?? [] };
}

export async function saveAcquisitionApprovalTier(formData: FormData) {
  await requireAdministrator();
  const id = String(formData.get('alcada_id') ?? '').trim();
  const nome = String(formData.get('nome') ?? '').trim();
  const rawLimit = String(formData.get('limite_maximo') ?? '').trim();
  if ((id && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))
    || nome.length < 2 || nome.length > 120 || !/^\d{1,12}(\.\d{1,2})?$/.test(rawLimit)) {
    throw new Error('Informe nome e limite de alçada válidos.');
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc('biblioteca_aquisicao_alcada_salvar', {
    p_alcada_id: id || null,
    p_nome: nome,
    p_limite_maximo: Number(rawLimit),
  });
  if (error) throw new Error('Não foi possível salvar a alçada. Confira se o limite não está repetido.');
  revalidatePath(route);
  revalidatePath('/admin/usuarios/papeis');
}

export async function deactivateAcquisitionApprovalTier(formData: FormData) {
  await requireAdministrator();
  const id = String(formData.get('alcada_id') ?? '').trim();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    throw new Error('Alçada inválida.');
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('biblioteca_aquisicao_alcada_desativar', { p_alcada_id: id });
  if (error || data !== true) throw new Error('Não foi possível desativar a alçada.');
  revalidatePath(route);
}

export async function saveMinimumAcquisitionQuotes(formData: FormData) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  const rawMinimum = String(formData.get('minimo_cotacoes_aquisicao') ?? '').trim();
  const minimum = Number(rawMinimum);
  if (!/^\d{1,3}$/.test(rawMinimum) || minimum > 100) {
    throw new Error('O mínimo de cotações deve ser um número inteiro entre 0 e 100.');
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc('biblioteca_definir_minimo_cotacoes_aquisicao', { p_minimo: minimum });
  if (error) throw new Error('Não foi possível salvar o mínimo de cotações da Biblioteca.');
  revalidatePath(route);
}

const acquisitionStatuses = new Set(['rascunho', 'solicitado', 'aprovado', 'parcial', 'recebido', 'cancelado']);

function reportDate(value: string | undefined, end = false) {
  if (!value) return null;
  const parsed = new Date(`${value}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new Error('Informe datas válidas para o relatório.');
  }
  const date = new Date(`${value}T00:00:00-03:00`);
  if (end) date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString();
}

export async function getAcquisitionReport(filters: { from?: string; to?: string; status?: string; supplierId?: string } = {}) {
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
  const from = reportDate(filters.from);
  const to = reportDate(filters.to, true);
  if (filters.from && filters.to && filters.from > filters.to) throw new Error('A data inicial deve ser anterior à data final.');
  const status = String(filters.status ?? '').trim();
  const supplierId = String(filters.supplierId ?? '').trim();
  if (status && !acquisitionStatuses.has(status)) throw new Error('Situação de pedido inválida.');
  if (supplierId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(supplierId)) {
    throw new Error('Fornecedor inválido.');
  }
  const supabase = await createClient();
  const suppliersQuery = (supabase as any).from('biblioteca_fornecedores').select('id,nome').order('nome').limit(1000);
  const suppliersResult = await suppliersQuery;
  if (suppliersResult.error) throw new Error('Não foi possível carregar os fornecedores do relatório.');
  const orders: any[] = [];
  for (let offset = 0; offset < 50000; offset += 1000) {
    let query = (supabase as any).from('biblioteca_pedidos_aquisicao')
      .select('id,numero,status,criado_em,fornecedor_id,biblioteca_fornecedores(nome),biblioteca_itens_pedido_aquisicao(quantidade_solicitada,quantidade_recebida,preco_unitario),biblioteca_cotacoes_aquisicao(frete,selecionada)')
      .order('criado_em', { ascending: false }).range(offset, offset + 999);
    if (from) query = query.gte('criado_em', from);
    if (to) query = query.lt('criado_em', to);
    if (status) query = query.eq('status', status);
    if (supplierId) query = query.eq('fornecedor_id', supplierId);
    const { data, error } = await query;
    if (error) throw new Error('Não foi possível carregar os pedidos do relatório.');
    orders.push(...(data ?? []));
    if (!data || data.length < 1000) return { orders, suppliers: suppliersResult.data ?? [] };
  }
  throw new Error('O relatório contém mais de 50.000 pedidos. Aplique filtros de data ou fornecedor.');
}

function requiredText(value: FormDataEntryValue | null, max: number) {
  const text = String(value ?? '').trim();
  if (!text || text.length > max) throw new Error('Preencha os campos obrigatórios com valores válidos.');
  return text;
}

export async function createAcquisitionOrder(formData: FormData) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  const supplierId = requiredText(formData.get('fornecedor_id'), 64);
  const observation = String(formData.get('observacao') ?? '').trim();
  if (observation.length > 2000) throw new Error('A observação deve ter até 2.000 caracteres.');
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('biblioteca_pedido_aquisicao_criar', { p_fornecedor_id: supplierId, p_observacao: observation || null });
  if (error || !data) throw new Error('Não foi possível criar o pedido de aquisição.');
  revalidatePath(route);
}

export async function addAcquisitionOrderItem(orderId: string, formData: FormData) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  const workId = requiredText(formData.get('obra_id'), 64);
  const quantity = Number(formData.get('quantidade'));
  const rawPrice = String(formData.get('preco_unitario') ?? '').trim().replace(',', '.');
  const price = rawPrice ? Number(rawPrice) : null;
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 1000 || (price !== null && (!Number.isFinite(price) || price < 0 || price > 9999999999.99))) {
    throw new Error('Quantidade ou preço unitário inválido.');
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc('biblioteca_pedido_aquisicao_adicionar_item', {
    p_pedido_id: orderId, p_obra_id: workId, p_quantidade: quantity, p_preco_unitario: price,
  });
  if (error) throw new Error('Não foi possível adicionar este título ao pedido.');
  revalidatePath(route);
}

export async function registerAcquisitionQuote(orderId: string, formData: FormData) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  const supplierId = requiredText(formData.get('fornecedor_id'), 64);
  const validityValue = String(formData.get('validade') ?? '').trim();
  const validity = validityValue || null;
  if (validity && !/^\d{4}-\d{2}-\d{2}$/.test(validity)) throw new Error('Informe uma data de validade válida.');
  const rawFreight = String(formData.get('frete') ?? '').trim().replace(',', '.');
  const freight = rawFreight ? Number(rawFreight) : 0;
  if (!Number.isFinite(freight) || freight < 0 || freight > 9999999999.99 || Math.abs(Math.round(freight * 100) - freight * 100) > 1e-7) {
    throw new Error('Informe um frete válido.');
  }
  const observation = String(formData.get('observacao') ?? '').trim();
  if (observation.length > 2000) throw new Error('A observação deve ter até 2.000 caracteres.');
  const items: Array<{ item_id: string; preco_unitario: number }> = [];
  for (const [key, value] of formData.entries()) {
    if (!key.startsWith('preco_')) continue;
    const itemId = key.slice('preco_'.length);
    const rawPrice = String(value).trim().replace(',', '.');
    const price = Number(rawPrice);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(itemId)
      || !rawPrice || !Number.isFinite(price) || price < 0 || price > 9999999999.99 || Math.abs(Math.round(price * 100) - price * 100) > 1e-7) {
      throw new Error('Informe um preço válido para cada item do pedido.');
    }
    items.push({ item_id: itemId, preco_unitario: price });
  }
  if (!items.length) throw new Error('Adicione itens ao pedido antes de registrar uma cotação.');
  const supabase = await createClient();
  const { error } = await supabase.rpc('biblioteca_pedido_aquisicao_registrar_cotacao', {
    p_pedido_id: orderId, p_fornecedor_id: supplierId, p_validade: validity, p_frete: freight,
    p_observacao: observation || null, p_itens: items,
  });
  if (error) throw new Error('Não foi possível registrar a cotação. Confira se há um preço para cada item do pedido.');
  revalidatePath(route);
}

export async function selectAcquisitionQuote(quoteId: string) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  const supabase = await createClient();
  const { error } = await supabase.rpc('biblioteca_pedido_aquisicao_selecionar_cotacao', { p_cotacao_id: quoteId });
  if (error) throw new Error('Não foi possível selecionar esta cotação. Confira a validade e a situação do pedido.');
  revalidatePath(route);
}

export async function transitionAcquisitionOrder(orderId: string, action: 'solicitar' | 'aprovar' | 'cancelar', formData?: FormData) {
  await requireModuleAccess(action === 'aprovar' ? 'pode_aprovar_aquisicoes_biblioteca' : 'pode_biblioteca_operar', ['administrador']);
  const reason = String(formData?.get('motivo') ?? '').trim();
  if (action === 'cancelar' && reason.length < 3) throw new Error('Informe o motivo do cancelamento.');
  const supabase = await createClient();
  const { error } = await supabase.rpc('biblioteca_pedido_aquisicao_transicionar', {
    p_pedido_id: orderId, p_acao: action, p_motivo: reason || null,
  });
  if (error?.message.includes('Saldo insuficiente no orçamento financeiro')) {
    throw new Error('A aprovação foi recusada porque não há saldo no orçamento aplicável. Consulte o Financeiro.');
  }
  if (error?.message.includes('comprometer o orçamento')) {
    throw new Error('Informe os preços de todos os itens para comprometer o orçamento.');
  }
  if (error) throw new Error('Não foi possível alterar a situação do pedido.');
  revalidatePath(route);
}

export async function receiveAcquisitionOrderItem(itemId: string, formData: FormData) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  const quantity = Number(formData.get('quantidade'));
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 1000) throw new Error('Informe uma quantidade recebida válida.');
  const supabase = await createClient();
  const { error } = await supabase.rpc('biblioteca_pedido_aquisicao_receber', { p_item_id: itemId, p_quantidade: quantity });
  if (error) throw new Error('Não foi possível registrar o recebimento. Confira a aprovação e o saldo do item.');
  revalidatePath(route);
  revalidatePath('/admin/biblioteca');
  revalidatePath('/admin/biblioteca/inventarios');
}
