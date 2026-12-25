"use server";

import { revalidatePath, revalidateTag } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { requireModuleAccess } from '@/lib/auth/permissions';

export type BibliotecaSituacaoExemplar = {
  codigo: string;
  nome: string;
  impede_emprestimo: boolean;
  ignorar_inventario: boolean;
  controlado_circulacao: boolean;
  sistema: boolean;
  ativo: boolean;
};

export async function getSituacoesExemplares(options?: { includeInactive?: boolean }) {
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
  const supabase = await createClient();
  let query = (supabase as any).from('biblioteca_situacoes_exemplares')
    .select('codigo,nome,impede_emprestimo,ignorar_inventario,controlado_circulacao,sistema,ativo')
    .order('nome').limit(1000);
  if (!options?.includeInactive) query = query.eq('ativo', true);
  const { data, error } = await query;
  if (error) throw new Error('Não foi possível carregar as situações dos exemplares.');
  return (data ?? []) as BibliotecaSituacaoExemplar[];
}

export async function createSituacaoExemplar(formData: FormData) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  const codigo = String(formData.get('codigo') ?? '').trim().toLowerCase();
  const nome = String(formData.get('nome') ?? '').trim();
  const impedeEmprestimo = formData.get('impede_emprestimo') === 'on';
  const ignorarInventario = formData.get('ignorar_inventario') === 'on';
  if (!/^[a-z][a-z0-9_]{1,31}$/.test(codigo) || nome.length < 2 || nome.length > 60) {
    throw new Error('Informe código de 2 a 32 caracteres (letras minúsculas, números e _) e nome de 2 a 60 caracteres.');
  }
  const supabase = await createClient();
  const { error } = await (supabase as any).from('biblioteca_situacoes_exemplares').insert({
    codigo, nome, impede_emprestimo: impedeEmprestimo, ignorar_inventario: ignorarInventario,
  });
  if (error?.code === '23505') throw new Error('Este código de situação já existe.');
  if (error) throw new Error('Não foi possível criar a situação do exemplar.');
  revalidatePath('/admin/biblioteca/situacoes');
  revalidatePath('/admin/biblioteca/cadastros');
  revalidatePath('/admin/biblioteca');
  revalidateTag('public-library-books', { expire: 0 });
  revalidatePath('/admin/biblioteca');
}

export async function setSituacaoExemplarActive(codigo: string, active: boolean) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  if (!/^[a-z][a-z0-9_]{1,31}$/.test(codigo)) throw new Error('Situação inválida.');
  const supabase = await createClient();
  const { data, error } = await (supabase as any).from('biblioteca_situacoes_exemplares')
    .update({ ativo: active }).eq('codigo', codigo).eq('sistema', false)
    .select('codigo').maybeSingle();
  if (error || !data) throw new Error('Situações de sistema não podem ser desativadas.');
  revalidatePath('/admin/biblioteca/situacoes');
  revalidatePath('/admin/biblioteca/cadastros');
  revalidatePath('/admin/biblioteca');
  revalidateTag('public-library-books', { expire: 0 });
}

export async function updateSituacaoExemplar(codigo: string, formData: FormData) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  if (!/^[a-z][a-z0-9_]{1,31}$/.test(codigo)) throw new Error('Situação inválida.');
  const nome = String(formData.get('nome') ?? '').trim();
  if (nome.length < 2 || nome.length > 60) throw new Error('O nome deve ter entre 2 e 60 caracteres.');
  const supabase = await createClient();
  const { data: existing, error: readError } = await (supabase as any).from('biblioteca_situacoes_exemplares')
    .select('sistema,impede_emprestimo,ignorar_inventario').eq('codigo', codigo).maybeSingle();
  if (readError || !existing) throw new Error('Situação não encontrada.');
  const payload = existing.sistema
    ? { nome, atualizado_em: new Date().toISOString() }
    : { nome, impede_emprestimo: formData.get('impede_emprestimo') === 'on', ignorar_inventario: formData.get('ignorar_inventario') === 'on', atualizado_em: new Date().toISOString() };
  const { error } = await (supabase as any).from('biblioteca_situacoes_exemplares').update(payload).eq('codigo', codigo);
  if (error) throw new Error('Não foi possível atualizar esta situação.');
  revalidatePath('/admin/biblioteca/situacoes');
  revalidatePath('/admin/biblioteca/cadastros');
  revalidatePath('/admin/biblioteca');
  revalidateTag('public-library-books', { expire: 0 });
}
