"use server";

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { requireModuleAccess } from '@/lib/auth/permissions';

const references = {
  autores: 'catalogo_autores',
  editoras: 'catalogo_editoras',
  assuntos: 'catalogo_assuntos',
  localizacoes: 'biblioteca_localizacoes',
  tipos_materiais: 'catalogo_tipos_materiais',
  colecoes: 'catalogo_colecoes',
} as const;
export type ReferenceKind = keyof typeof references;
export type CatalogReference = { id: string; nome: string; ativo: boolean; descricao?: string | null };

export async function getCatalogReferences() {
  await requireModuleAccess('pode_biblioteca', ['bibliotecario']);
  const supabase = await createClient();
  const pairs = await Promise.all(Object.entries(references).map(async ([kind, table]) => {
    const columns = kind === 'localizacoes' || kind === 'colecoes' ? 'id,nome,ativo,descricao' : 'id,nome,ativo';
    const { data, error } = await (supabase as any).from(table).select(columns).order('nome').limit(1000);
    if (error) throw new Error('Não foi possível carregar os cadastros do catálogo.');
    return [kind, data ?? []] as const;
  }));
  return Object.fromEntries(pairs) as Record<ReferenceKind, CatalogReference[]>;
}

export async function createCatalogReference(kind: ReferenceKind, formData: FormData) {
  await requireModuleAccess('pode_biblioteca', ['bibliotecario']);
  const table = references[kind];
  if (!table) throw new Error('Cadastro inválido.');
  const nome = String(formData.get('nome') ?? '').trim();
  const descricao = String(formData.get('descricao') ?? '').trim() || null;
  if (nome.length < 2 || nome.length > (kind === 'assuntos' || kind === 'localizacoes' || kind === 'colecoes' ? 160 : 200)) {
    throw new Error('O nome informado não atende ao limite deste cadastro.');
  }
  const supabase = await createClient();
  const { error } = await (supabase as any).from(table).insert(kind === 'localizacoes' || kind === 'colecoes' ? { nome, descricao } : { nome });
  if (error?.code === '23505') throw new Error('Já existe um cadastro com este nome.');
  if (error) throw new Error('Não foi possível criar o cadastro.');
  revalidatePath('/admin/biblioteca/cadastros');
}

export async function setCatalogReferenceActive(kind: ReferenceKind, id: string, active: boolean) {
  await requireModuleAccess('pode_biblioteca', ['bibliotecario']);
  if (!Object.hasOwn(references, kind)) throw new Error('Cadastro inválido.');
  const supabase = await createClient();
  const { error } = await (supabase as any).from(references[kind]).update({ ativo: active }).eq('id', id);
  if (error) throw new Error('Não foi possível atualizar o cadastro.');
  revalidatePath('/admin/biblioteca/cadastros');
}
