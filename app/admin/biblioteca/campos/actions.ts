'use server';

import { revalidatePath, revalidateTag } from 'next/cache';
import { requireModuleAccess } from '@/lib/auth/permissions';
import { createClient } from '@/lib/supabase/server';
import { parseCustomCatalogFieldDefinition, validateCustomCatalogFieldValue, type CustomCatalogField } from '@/lib/biblioteca/custom-catalog-fields';

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function listCustomCatalogFields() {
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
  const supabase = await createClient();
  const { data, error } = await (supabase as any).from('catalogo_campos_personalizados')
    .select('id,nome,tipo,opcoes,exibir_no_opac,ativo,ordem').order('ordem').order('nome').limit(200);
  if (error) throw new Error('Não foi possível consultar os campos personalizados.');
  return (data ?? []) as CustomCatalogField[];
}

export async function createCustomCatalogField(formData: FormData) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  const definition = parseCustomCatalogFieldDefinition({
    nome: String(formData.get('nome') ?? ''),
    tipo: String(formData.get('tipo') ?? ''),
    opcoes: String(formData.get('opcoes') ?? ''),
    exibir_no_opac: formData.get('exibir_no_opac') === 'on',
  });
  const supabase = await createClient();
  const { error } = await (supabase as any).from('catalogo_campos_personalizados').insert(definition);
  if (error?.code === '23505') throw new Error('Já existe um campo personalizado com este nome.');
  if (error) throw new Error('Não foi possível criar o campo personalizado.');
  revalidatePath('/admin/biblioteca/campos');
  revalidateTag('public-library-books', { expire: 0 });
}

export async function updateCustomCatalogFieldVisibility(id: string, active: boolean, publicVisible: boolean) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  if (!uuidPattern.test(id)) throw new Error('Campo personalizado inválido.');
  const supabase = await createClient();
  const { error } = await (supabase as any).from('catalogo_campos_personalizados')
    .update({ ativo: active, exibir_no_opac: publicVisible }).eq('id', id);
  if (error) throw new Error('Não foi possível atualizar o campo personalizado.');
  revalidatePath('/admin/biblioteca/campos');
  revalidateTag('public-library-books', { expire: 0 });
}

export async function getWorkCustomFields(obraId: string) {
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
  if (!uuidPattern.test(obraId)) throw new Error('Obra inválida.');
  const supabase = await createClient();
  const { data: obra, error: obraError } = await supabase.from('obras').select('livro_id').eq('id', obraId).maybeSingle();
  if (obraError || !obra?.livro_id) throw new Error('Obra não encontrada.');
  const [{ data: fields, error: fieldsError }, { data: values, error: valuesError }] = await Promise.all([
    (supabase as any).from('catalogo_campos_personalizados').select('id,nome,tipo,opcoes,exibir_no_opac,ativo,ordem').order('ordem').order('nome').limit(200),
    (supabase as any).from('catalogo_livro_campos_personalizados').select('campo_id,valor').eq('livro_id', obra.livro_id),
  ]);
  if (fieldsError || valuesError) throw new Error('Não foi possível carregar os campos da obra.');
  const valuesByField = new Map((values ?? []).map((row: { campo_id: string; valor: string }) => [row.campo_id, row.valor]));
  return { fields: fields as CustomCatalogField[], values: Object.fromEntries(valuesByField) as Record<string, string> };
}

export async function setWorkCustomFields(obraId: string, values: Record<string, string>) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  if (!uuidPattern.test(obraId) || Object.keys(values).length > 50 || Object.keys(values).some((id) => !uuidPattern.test(id))) {
    throw new Error('Obra ou campos personalizados inválidos.');
  }
  const supabase = await createClient();
  const { data: fields, error: fieldsError } = await (supabase as any).from('catalogo_campos_personalizados')
    .select('id,tipo,opcoes').in('id', Object.keys(values)).eq('ativo', true);
  if (fieldsError) throw new Error('Não foi possível validar os campos personalizados.');
  const definitions = new Map<string, { id: string; tipo: Parameters<typeof validateCustomCatalogFieldValue>[0]; opcoes: string[] }>(
    (fields ?? []).map((field: { id: string; tipo: Parameters<typeof validateCustomCatalogFieldValue>[0]; opcoes: string[] }) => [field.id, field]),
  );
  const normalized: Record<string, string> = {};
  for (const [id, value] of Object.entries(values)) {
    const field = definitions.get(id);
    if (!field) throw new Error('Um campo personalizado está inativo ou indisponível.');
    normalized[id] = validateCustomCatalogFieldValue(field.tipo, value, field.opcoes ?? []);
  }
  const { error } = await (supabase as any).rpc('library_set_work_custom_fields', { p_obra_id: obraId, p_values: normalized });
  if (error) throw new Error('Não foi possível salvar os campos personalizados.');
  revalidatePath(`/admin/biblioteca/${obraId}/campos`);
  revalidatePath('/biblioteca/livros');
  revalidateTag('public-library-books', { expire: 0 });
}
