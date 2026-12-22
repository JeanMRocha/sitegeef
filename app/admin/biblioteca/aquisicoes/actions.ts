'use server';

import { revalidatePath } from 'next/cache';
import { requireModuleAccess } from '@/lib/auth/permissions';
import { createClient } from '@/lib/supabase/server';

const route = '/admin/biblioteca/aquisicoes';

export async function getAcquisitionOrders() {
  await requireModuleAccess('pode_biblioteca', ['bibliotecario']);
  const supabase = await createClient();
  const [{ data: orders, error }, { data: suppliers, error: suppliersError }, { data: works, error: worksError }] = await Promise.all([
    (supabase as any).from('biblioteca_pedidos_aquisicao')
      .select('id,numero,fornecedor_id,status,observacao,criado_em,solicitado_em,aprovado_em,biblioteca_fornecedores(nome),biblioteca_itens_pedido_aquisicao(id,obra_id,quantidade_solicitada,quantidade_recebida,preco_unitario,obras(titulo)),biblioteca_pedido_aquisicao_eventos(acao,motivo,realizado_em)')
      .order('criado_em', { ascending: false }).limit(500),
    (supabase as any).from('biblioteca_fornecedores').select('id,nome').eq('ativo', true).order('nome').limit(1000),
    (supabase as any).from('obras').select('id,titulo,isbn').eq('ativo', true).order('titulo').limit(5000),
  ]);
  if (error || suppliersError || worksError) throw new Error('Não foi possível carregar os pedidos de aquisição.');
  return { orders: orders ?? [], suppliers: suppliers ?? [], works: works ?? [] };
}

function requiredText(value: FormDataEntryValue | null, max: number) {
  const text = String(value ?? '').trim();
  if (!text || text.length > max) throw new Error('Preencha os campos obrigatórios com valores válidos.');
  return text;
}

export async function createAcquisitionOrder(formData: FormData) {
  await requireModuleAccess('pode_biblioteca', ['bibliotecario']);
  const supplierId = requiredText(formData.get('fornecedor_id'), 64);
  const observation = String(formData.get('observacao') ?? '').trim();
  if (observation.length > 2000) throw new Error('A observação deve ter até 2.000 caracteres.');
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('biblioteca_pedido_aquisicao_criar', { p_fornecedor_id: supplierId, p_observacao: observation || null });
  if (error || !data) throw new Error('Não foi possível criar o pedido de aquisição.');
  revalidatePath(route);
}

export async function addAcquisitionOrderItem(orderId: string, formData: FormData) {
  await requireModuleAccess('pode_biblioteca', ['bibliotecario']);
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

export async function transitionAcquisitionOrder(orderId: string, action: 'solicitar' | 'aprovar' | 'cancelar', formData?: FormData) {
  await requireModuleAccess('pode_biblioteca', ['bibliotecario']);
  const reason = String(formData?.get('motivo') ?? '').trim();
  if (action === 'cancelar' && reason.length < 3) throw new Error('Informe o motivo do cancelamento.');
  const supabase = await createClient();
  const { error } = await supabase.rpc('biblioteca_pedido_aquisicao_transicionar', {
    p_pedido_id: orderId, p_acao: action, p_motivo: reason || null,
  });
  if (error) throw new Error('Não foi possível alterar a situação do pedido.');
  revalidatePath(route);
}

export async function receiveAcquisitionOrderItem(itemId: string, formData: FormData) {
  await requireModuleAccess('pode_biblioteca', ['bibliotecario']);
  const quantity = Number(formData.get('quantidade'));
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 1000) throw new Error('Informe uma quantidade recebida válida.');
  const supabase = await createClient();
  const { error } = await supabase.rpc('biblioteca_pedido_aquisicao_receber', { p_item_id: itemId, p_quantidade: quantity });
  if (error) throw new Error('Não foi possível registrar o recebimento. Confira a aprovação e o saldo do item.');
  revalidatePath(route);
  revalidatePath('/admin/biblioteca');
  revalidatePath('/admin/biblioteca/inventarios');
}
