'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { requireModuleAccess } from '@/lib/auth/permissions';

const route = '/admin/biblioteca/seriados/frequencias';
export type SerialFrequency = { codigo: string; nome: string; unidade: 'dia' | 'semana' | 'mes' | 'ano'; quantidade: number; ativo: boolean; sistema: boolean; em_uso: boolean };

export async function getSerialFrequencies(includeInactive = true) {
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
  const supabase = await createClient();
  const [{ data: rows, error }, { data: subscriptions, error: subscriptionError }] = await Promise.all([
    (supabase as any).from('biblioteca_periodicidades_seriados').select('codigo,nome,unidade,quantidade,ativo,sistema').order('nome').limit(1000),
    (supabase as any).from('biblioteca_assinaturas_seriados').select('periodicidade').limit(5000),
  ]);
  if (error || subscriptionError) throw new Error('Não foi possível carregar as periodicidades dos periódicos.');
  const used = new Set((subscriptions ?? []).map((row: { periodicidade: string }) => row.periodicidade));
  return ((rows ?? []) as Omit<SerialFrequency, 'em_uso'>[])
    .filter((frequency) => includeInactive || frequency.ativo)
    .map((frequency) => ({ ...frequency, em_uso: used.has(frequency.codigo) }));
}

export async function createSerialFrequency(formData: FormData) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  const codigo = String(formData.get('codigo') ?? '').trim().toLowerCase();
  const nome = String(formData.get('nome') ?? '').trim();
  const unidade = String(formData.get('unidade') ?? '');
  const quantidade = Number(formData.get('quantidade'));
  if (!/^[a-z][a-z0-9_]{1,39}$/.test(codigo) || nome.length < 2 || nome.length > 80
    || !['dia', 'semana', 'mes', 'ano'].includes(unidade) || !Number.isInteger(quantidade) || quantidade < 1 || quantidade > 365) {
    throw new Error('Informe código e nome válidos, uma unidade de tempo e quantidade entre 1 e 365.');
  }
  const supabase = await createClient();
  const { error } = await (supabase as any).from('biblioteca_periodicidades_seriados').insert({ codigo, nome, unidade, quantidade });
  if (error?.code === '23505') throw new Error('Este código de periodicidade já existe.');
  if (error) throw new Error('Não foi possível cadastrar a periodicidade.');
  revalidatePath(route);
  revalidatePath('/admin/biblioteca/seriados');
}

export async function updateSerialFrequency(codigo: string, formData: FormData) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  if (!/^[a-z][a-z0-9_]{1,39}$/.test(codigo)) throw new Error('Periodicidade inválida.');
  const nome = String(formData.get('nome') ?? '').trim();
  if (nome.length < 2 || nome.length > 80) throw new Error('Informe um nome entre 2 e 80 caracteres.');
  const supabase = await createClient();
  const [{ data: current, error: currentError }, { data: usage, error: usageError }] = await Promise.all([
    (supabase as any).from('biblioteca_periodicidades_seriados').select('sistema,unidade,quantidade').eq('codigo', codigo).maybeSingle(),
    (supabase as any).from('biblioteca_assinaturas_seriados').select('id').eq('periodicidade', codigo).limit(1),
  ]);
  if (currentError || usageError || !current) throw new Error('Periodicidade não encontrada.');
  const inUse = Boolean(usage?.length);
  let payload: Record<string, string | number> = { nome, atualizado_em: new Date().toISOString() };
  if (!current.sistema && !inUse) {
    const unidade = String(formData.get('unidade') ?? '');
    const quantidade = Number(formData.get('quantidade'));
    if (!['dia', 'semana', 'mes', 'ano'].includes(unidade) || !Number.isInteger(quantidade) || quantidade < 1 || quantidade > 365) throw new Error('Unidade e quantidade de periodicidade inválidas.');
    payload = { ...payload, unidade, quantidade };
  }
  const { error } = await (supabase as any).from('biblioteca_periodicidades_seriados').update(payload).eq('codigo', codigo);
  if (error) throw new Error('Não foi possível atualizar a periodicidade.');
  revalidatePath(route);
  revalidatePath('/admin/biblioteca/seriados');
}

export async function setSerialFrequencyActive(codigo: string, active: boolean) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  if (!/^[a-z][a-z0-9_]{1,39}$/.test(codigo)) throw new Error('Periodicidade inválida.');
  const supabase = await createClient();
  if (!active) {
    const { data: usage, error: usageError } = await (supabase as any).from('biblioteca_assinaturas_seriados').select('id').eq('periodicidade', codigo).limit(1);
    if (usageError || usage?.length) throw new Error('Não é possível desativar uma periodicidade usada por assinaturas.');
  }
  const { data, error } = await (supabase as any).from('biblioteca_periodicidades_seriados').update({ ativo: active }).eq('codigo', codigo).eq('sistema', false).select('codigo').maybeSingle();
  if (error || !data) throw new Error('Periodicidades de sistema não podem ser desativadas.');
  revalidatePath(route);
  revalidatePath('/admin/biblioteca/seriados');
}
