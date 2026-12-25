"use server";

import { revalidatePath, revalidateTag } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { requireModuleAccess } from '@/lib/auth/permissions';
import { catalogIdentifierTypes, type CatalogIdentifier, type CatalogIdentifierType } from '@/lib/biblioteca/catalog-identifiers';

const references = {
  autores: 'catalogo_autores',
  editoras: 'catalogo_editoras',
  assuntos: 'catalogo_assuntos',
  locais_publicacao: 'catalogo_locais_publicacao',
  localizacoes: 'biblioteca_localizacoes',
  fornecedores: 'biblioteca_fornecedores',
  tipos_materiais: 'catalogo_tipos_materiais',
  colecoes: 'catalogo_colecoes',
  idiomas: 'catalogo_idiomas',
  series: 'catalogo_series',
  marcadores: 'catalogo_marcadores',
} as const;
export type ReferenceKind = keyof typeof references;
export type CatalogReference = { id: string; nome: string; ativo: boolean; descricao?: string | null; url?: string | null };
export type CatalogMarker = { id: string; nome: string; ativo: boolean; url: string | null };
export type ExemplarCodePattern = {
  id: string;
  nome: string;
  prefixo: string;
  sufixo: string;
  proximo_numero: number;
  largura_numero: number;
  ativo: boolean;
  criado_em: string;
};
function requireUuid(value: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) throw new Error('Registro bibliográfico inválido.');
}

async function resolveCatalogBookId(supabase: Awaited<ReturnType<typeof createClient>>, obraId: string) {
  requireUuid(obraId);
  const { data, error } = await supabase.from('obras').select('livro_id').eq('id', obraId).maybeSingle();
  if (error || !data?.livro_id) throw new Error('Obra não encontrada no catálogo compartilhado.');
  return data.livro_id;
}

export async function getCatalogReferences() {
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
  const supabase = await createClient();
  const pairs = await Promise.all(Object.entries(references).map(async ([kind, table]) => {
    const columns = kind === 'localizacoes' || kind === 'colecoes' || kind === 'series' || kind === 'fornecedores' ? 'id,nome,ativo,descricao' : kind === 'marcadores' ? 'id,nome,ativo,url' : 'id,nome,ativo';
    const { data, error } = await (supabase as any).from(table).select(columns).order('nome').limit(1000);
    if (error) throw new Error('Não foi possível carregar os cadastros do catálogo.');
    return [kind, data ?? []] as const;
  }));
  return Object.fromEntries(pairs) as Record<ReferenceKind, CatalogReference[]>;
}

export async function createCatalogReference(kind: ReferenceKind, formData: FormData) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  const table = references[kind];
  if (!table) throw new Error('Cadastro inválido.');
  const nome = String(formData.get('nome') ?? '').trim();
  const descricao = String(formData.get('descricao') ?? '').trim() || null;
  const url = String(formData.get('url') ?? '').trim() || null;
  if (kind === 'marcadores' && url) {
    let parsed: URL;
    try { parsed = new URL(url); } catch { throw new Error('Informe uma URL válida para o marcador.'); }
    if (!['http:', 'https:'].includes(parsed.protocol) || url.length > 2048) throw new Error('O marcador aceita somente URLs HTTP ou HTTPS de até 2048 caracteres.');
  }
  if (nome.length < 2 || nome.length > (kind === 'idiomas' || kind === 'marcadores' ? 120 : kind === 'assuntos' || kind === 'localizacoes' || kind === 'locais_publicacao' || kind === 'colecoes' || kind === 'series' ? 160 : 200)) {
    throw new Error('O nome informado não atende ao limite deste cadastro.');
  }
  const supabase = await createClient();
  const payload = kind === 'marcadores' ? { nome, url } : kind === 'localizacoes' || kind === 'colecoes' || kind === 'series' || kind === 'fornecedores' ? { nome, descricao } : { nome };
  const { error } = await (supabase as any).from(table).insert(payload);
  if (error?.code === '23505') throw new Error('Já existe um cadastro com este nome.');
  if (error) throw new Error('Não foi possível criar o cadastro.');
  revalidatePath('/admin/biblioteca/cadastros');
  if (kind === 'marcadores') revalidateTag('public-library-books', { expire: 0 });
}

export async function getWorkMarkers(obraId: string) {
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
  const supabase = await createClient();
  const livroId = await resolveCatalogBookId(supabase, obraId);
  const [{ data: markers, error: markersError }, { data: selected, error: selectedError }] = await Promise.all([
    (supabase as any).from('catalogo_marcadores').select('id,nome,ativo,url').order('nome').limit(1000),
    (supabase as any).from('catalogo_livro_marcadores').select('marcador_id').eq('livro_id', livroId),
  ]);
  if (markersError || selectedError) throw new Error('Não foi possível carregar os marcadores da obra.');
  return { markers: (markers ?? []) as CatalogMarker[], selectedIds: (selected ?? []).map((row: { marcador_id: string }) => row.marcador_id), livroId };
}

export async function setWorkMarkers(obraId: string, markerIds: string[]) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  const supabase = await createClient();
  const livroId = await resolveCatalogBookId(supabase, obraId);
  const selectedIds = [...new Set(markerIds)];
  if (selectedIds.length > 50 || selectedIds.some((id) => !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))) {
    throw new Error('Selecione até 50 marcadores válidos.');
  }
  const { error } = await (supabase as any).rpc('library_set_work_markers', { p_obra_id: obraId, p_marcador_ids: selectedIds });
  if (error) throw new Error('Não foi possível salvar os marcadores da obra.');
  revalidatePath(`/admin/biblioteca/${obraId}/marcadores`);
  revalidatePath('/biblioteca/livros');
  revalidateTag('public-library-books', { expire: 0 });
}

export async function setCatalogReferenceActive(kind: ReferenceKind, id: string, active: boolean) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  if (!Object.hasOwn(references, kind)) throw new Error('Cadastro inválido.');
  const supabase = await createClient();
  const { error } = await (supabase as any).from(references[kind]).update({ ativo: active }).eq('id', id);
  if (error) throw new Error('Não foi possível atualizar o cadastro.');
  revalidatePath('/admin/biblioteca/cadastros');
  if (kind === 'marcadores') revalidateTag('public-library-books', { expire: 0 });
}

export async function getCatalogIdentifiers(obraId: string) {
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
  const supabase = await createClient();
  const livroId = await resolveCatalogBookId(supabase, obraId);
  const { data, error } = await (supabase as any).from('catalogo_identificadores')
    .select('id,tipo,valor,observacao,criado_em').eq('livro_id', livroId).order('tipo').order('valor');
  if (error) throw new Error('Não foi possível carregar os identificadores do catálogo.');
  return (data ?? []) as CatalogIdentifier[];
}

export async function addCatalogIdentifier(obraId: string, formData: FormData) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  const tipo = String(formData.get('tipo') ?? '') as CatalogIdentifierType;
  const valor = String(formData.get('valor') ?? '').trim();
  const observacao = String(formData.get('observacao') ?? '').trim() || null;
  if (!catalogIdentifierTypes.includes(tipo) || valor.length < 2 || valor.length > 200 || (observacao && observacao.length > 300)) {
    throw new Error('Informe tipo, valor e observação dentro dos limites permitidos.');
  }
  const supabase = await createClient();
  const livroId = await resolveCatalogBookId(supabase, obraId);
  const userId = (await supabase.auth.getUser()).data.user?.id;
  if (!userId) throw new Error('Sessão inválida. Entre novamente.');
  const { error } = await (supabase as any).from('catalogo_identificadores').insert({ livro_id: livroId, tipo, valor, observacao, criado_por: userId });
  if (error?.code === '23505') throw new Error('Este identificador já está cadastrado para o tipo informado.');
  if (error) throw new Error('Não foi possível salvar o identificador bibliográfico.');
  revalidatePath(`/admin/biblioteca/${obraId}/identificadores`);
  revalidatePath('/admin/biblioteca/cadastros');
}

export async function deleteCatalogIdentifier(obraId: string, identifierId: string) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  requireUuid(identifierId);
  const supabase = await createClient();
  const livroId = await resolveCatalogBookId(supabase, obraId);
  const { error } = await (supabase as any).from('catalogo_identificadores').delete().eq('id', identifierId).eq('livro_id', livroId);
  if (error) throw new Error('Não foi possível remover o identificador bibliográfico.');
  revalidatePath(`/admin/biblioteca/${obraId}/identificadores`);
  revalidatePath('/biblioteca/livros');
}

export async function getExemplarCodePatterns(activeOnly = false) {
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
  const supabase = await createClient();
  let query = (supabase as any).from('biblioteca_padroes_codigo_exemplar')
    .select('id,nome,prefixo,sufixo,proximo_numero,largura_numero,ativo,criado_em')
    .order('nome');
  if (activeOnly) query = query.eq('ativo', true);
  const { data, error } = await query;
  if (error) throw new Error('Não foi possível carregar os padrões de código de exemplar.');
  return (data ?? []) as ExemplarCodePattern[];
}

export async function createExemplarCodePattern(formData: FormData) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  const nome = String(formData.get('nome') ?? '').trim();
  const prefixo = String(formData.get('prefixo') ?? '').trim().toUpperCase();
  const sufixo = String(formData.get('sufixo') ?? '').trim().toUpperCase();
  const largura = Number(formData.get('largura_numero'));
  if (nome.length < 2 || nome.length > 80
    || !/^[A-Z0-9._/-]{0,24}$/.test(prefixo)
    || !/^[A-Z0-9._/-]{0,24}$/.test(sufixo)
    || !Number.isInteger(largura) || largura < 1 || largura > 10
    || (!prefixo && !sufixo)) {
    throw new Error('Informe nome, prefixo ou sufixo e largura numérica válidos.');
  }
  const supabase = await createClient();
  const { error } = await (supabase as any).rpc('biblioteca_padroes_codigo_exemplar_criar', {
    p_nome: nome,
    p_prefixo: prefixo,
    p_sufixo: sufixo,
    p_largura_numero: largura,
  });
  if (error?.code === '23505') throw new Error('Já existe um padrão com este nome.');
  if (error) throw new Error('Não foi possível criar o padrão de código.');
  revalidatePath('/admin/biblioteca/cadastros/padroes-codigo');
}

export async function setExemplarCodePatternActive(id: string, active: boolean) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  requireUuid(id);
  const supabase = await createClient();
  const { error } = await (supabase as any).rpc('biblioteca_padroes_codigo_exemplar_definir_ativo', {
    p_id: id,
    p_ativo: active,
  });
  if (error) throw new Error('Não foi possível atualizar o padrão de código.');
  revalidatePath('/admin/biblioteca/cadastros/padroes-codigo');
}
