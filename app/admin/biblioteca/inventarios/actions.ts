"use server";

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { requireModuleAccess } from '@/lib/auth/permissions';

export type InventarioItem = {
  id: string;
  codigo: string;
  resultado: 'pendente' | 'localizado' | 'nao_localizado' | 'extra';
  localizado_em: string | null;
  exemplares?: { situacao?: string | null; obra?: { titulo?: string | null } | null } | null;
};

export type Inventario = {
  id: string;
  titulo: string;
  estado: 'em_andamento' | 'concluido' | 'cancelado';
  iniciado_em: string;
  concluido_em: string | null;
  total_snapshot: number;
  observacao: string | null;
};

export async function listarInventarios() {
  await requireModuleAccess('pode_biblioteca', ['bibliotecario']);
  const supabase = await createClient();
  const { data, error } = await (supabase as any).from('biblioteca_inventarios')
    .select('*').order('iniciado_em', { ascending: false }).limit(100);
  if (error) throw new Error(`Não foi possível carregar inventários: ${error.message}`);
  return (data ?? []) as Inventario[];
}

export async function getInventario(id: string) {
  await requireModuleAccess('pode_biblioteca', ['bibliotecario']);
  const supabase = await createClient();
  const [{ data: inventory, error }, { data: items, error: itemsError }] = await Promise.all([
    (supabase as any).from('biblioteca_inventarios').select('*').eq('id', id).maybeSingle(),
    (supabase as any).from('biblioteca_inventario_itens')
      .select('id,codigo,resultado,localizado_em,exemplares(situacao,obra:obras(titulo))')
      .eq('inventario_id', id).order('codigo').limit(5000),
  ]);
  if (error || itemsError) throw new Error('Não foi possível carregar o inventário.');
  return { inventario: inventory as Inventario | null, itens: (items ?? []) as InventarioItem[] };
}

export async function iniciarInventario(formData: FormData) {
  await requireModuleAccess('pode_biblioteca', ['bibliotecario']);
  const titulo = String(formData.get('titulo') ?? '').trim();
  const observacao = String(formData.get('observacao') ?? '').trim() || null;
  if (titulo.length < 2 || titulo.length > 160) throw new Error('Informe um título entre 2 e 160 caracteres.');
  const supabase = await createClient();
  const { data, error } = await (supabase as any).rpc('biblioteca_inventario_iniciar', { p_titulo: titulo, p_observacao: observacao });
  if (error || !data) throw new Error('Não foi possível iniciar o inventário.');
  revalidatePath('/admin/biblioteca/inventarios');
  return data as string;
}

export async function registrarCodigo(id: string, formData: FormData) {
  await requireModuleAccess('pode_biblioteca', ['bibliotecario']);
  const codigo = String(formData.get('codigo') ?? '').trim();
  if (!codigo || codigo.length > 120) throw new Error('Informe um código de até 120 caracteres.');
  const supabase = await createClient();
  const { error } = await (supabase as any).rpc('biblioteca_inventario_registrar_codigo', { p_inventario_id: id, p_codigo: codigo });
  if (error) throw new Error('Código não registrado. Confirme se o inventário está aberto.');
  revalidatePath(`/admin/biblioteca/inventarios/${id}`);
}

export async function encerrarInventario(id: string) {
  await requireModuleAccess('pode_biblioteca', ['bibliotecario']);
  const supabase = await createClient();
  const { error } = await (supabase as any).rpc('biblioteca_inventario_encerrar', { p_inventario_id: id });
  if (error) throw new Error('Não foi possível encerrar o inventário.');
  revalidatePath(`/admin/biblioteca/inventarios/${id}`);
  revalidatePath('/admin/biblioteca/inventarios');
}
