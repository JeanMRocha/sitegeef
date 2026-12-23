"use server";

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { requireModuleAccess } from '@/lib/auth/permissions';
import { BIBLIOTECA_CSV_MAX_ROWS, BibliotecaCsvLimitError } from '@/lib/biblioteca/csv';
import { inventoryDateExclusiveEnd, validateBibliotecaInventoryFilters, type BibliotecaInventoryFilters } from '@/lib/biblioteca/inventory-filters';
import { parseBibliotecaInventoryCodeList } from '@/lib/biblioteca/inventory-codes';
import { getSituacoesExemplares } from '../situacoes/actions';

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
  localizacao_id: string | null;
  assunto_id: string | null;
  situacao_exemplar: string | null;
};

export async function listarInventarios(filters: BibliotecaInventoryFilters = {}) {
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
  const valid = validateBibliotecaInventoryFilters(filters);
  const supabase = await createClient();
  const pageSize = 20;
  const buildQuery = () => {
    let query = (supabase as any).from('biblioteca_inventarios').select('*', { count: 'exact' });
    if (valid.state) query = query.eq('estado', valid.state);
    if (valid.from) query = query.gte('iniciado_em', `${valid.from}T00:00:00.000Z`);
    if (valid.to) query = query.lt('iniciado_em', inventoryDateExclusiveEnd(valid.to));
    return query.order('iniciado_em', { ascending: false });
  };
  let page = valid.page;
  let result = await buildQuery().range((page - 1) * pageSize, page * pageSize - 1);
  const total = result.count ?? 0;
  const lastPage = Math.max(1, Math.ceil(total / pageSize));
  if (page > lastPage) {
    page = lastPage;
    result = await buildQuery().range((page - 1) * pageSize, page * pageSize - 1);
  }
  if (result.error) throw new Error(`Não foi possível carregar inventários: ${result.error.message}`);
  return { inventarios: (result.data ?? []) as Inventario[], total, page, pageSize };
}

export async function getInventario(id: string) {
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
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

export async function getInventarioParaExportacao(id: string) {
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) throw new Error('Inventário inválido.');
  const supabase = await createClient();
  const { data: inventario, error } = await (supabase as any).from('biblioteca_inventarios').select('*').eq('id', id).maybeSingle();
  if (error) throw new Error('Não foi possível carregar o inventário.');
  if (!inventario) return null;
  const itens: Array<InventarioItem & { observacao: string | null }> = [];
  const pageSize = 1000;
  let afterId: string | null = null;
  while (true) {
    let query = (supabase as any).from('biblioteca_inventario_itens')
      .select('id,codigo,resultado,localizado_em,observacao,exemplares(situacao,obra:obras(titulo))')
      .eq('inventario_id', id).order('id').limit(pageSize);
    if (afterId) query = query.gt('id', afterId);
    const { data, error: itemsError } = await query;
    if (itemsError) throw new Error('Não foi possível exportar os itens do inventário.');
    const page = (data ?? []) as Array<InventarioItem & { observacao: string | null }>;
    if (itens.length + page.length + 1 > BIBLIOTECA_CSV_MAX_ROWS) throw new BibliotecaCsvLimitError();
    itens.push(...page);
    if (page.length < pageSize) break;
    afterId = page[page.length - 1].id;
  }
  return { inventario: inventario as Inventario, itens };
}

export async function iniciarInventario(formData: FormData) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  const titulo = String(formData.get('titulo') ?? '').trim();
  const observacao = String(formData.get('observacao') ?? '').trim() || null;
  const localizacaoId = String(formData.get('localizacao_id') ?? '').trim() || null;
  const assuntoId = String(formData.get('assunto_id') ?? '').trim() || null;
  const situationValue = String(formData.get('situacao_exemplar') ?? '').trim();
  const situacaoExemplar = situationValue || null;
  if (titulo.length < 2 || titulo.length > 160) throw new Error('Informe um título entre 2 e 160 caracteres.');
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if ((localizacaoId && !uuidPattern.test(localizacaoId)) || (assuntoId && !uuidPattern.test(assuntoId))) throw new Error('Selecione uma localização e um assunto válidos.');
  const statuses = await getSituacoesExemplares();
  if (situacaoExemplar && !statuses.some((status) => status.codigo === situacaoExemplar)) throw new Error('Selecione uma situação ativa.');
  const supabase = await createClient();
  const { data, error } = await (supabase as any).rpc('biblioteca_inventario_iniciar', {
    p_titulo: titulo,
    p_observacao: observacao,
    p_localizacao_id: localizacaoId,
    p_assunto_id: assuntoId,
    p_situacao_exemplar: situacaoExemplar,
  });
  if (error || !data) throw new Error('Não foi possível iniciar o inventário.');
  revalidatePath('/admin/biblioteca/inventarios');
  return data as string;
}

export async function registrarCodigo(id: string, formData: FormData) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  const codigo = String(formData.get('codigo') ?? '').trim();
  if (!codigo || codigo.length > 120) throw new Error('Informe um código de até 120 caracteres.');
  const supabase = await createClient();
  const { error } = await (supabase as any).rpc('biblioteca_inventario_registrar_codigo', { p_inventario_id: id, p_codigo: codigo });
  if (error) throw new Error('Código não registrado. Confirme se o inventário está aberto.');
  revalidatePath(`/admin/biblioteca/inventarios/${id}`);
}

export async function registrarListaCodigos(id: string, formData: FormData) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  const file = formData.get('arquivo');
  if (!(file instanceof File) || file.size < 1 || file.size > 2_000_000) {
    throw new Error('Selecione um arquivo TXT ou CSV de até 2 MB.');
  }
  const codes = parseBibliotecaInventoryCodeList(await file.text());
  const supabase = await createClient();
  const { data, error } = await (supabase as any).rpc('biblioteca_inventario_registrar_lista_codigos', {
    p_inventario_id: id,
    p_codigos: codes,
  });
  if (error || !data) throw new Error('Não foi possível importar a lista de códigos. Confirme se o inventário está aberto.');
  revalidatePath(`/admin/biblioteca/inventarios/${id}`);
  return data as { localizados: number; extras: number; duplicados: number };
}

export async function encerrarInventario(id: string) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  const supabase = await createClient();
  const { error } = await (supabase as any).rpc('biblioteca_inventario_encerrar', { p_inventario_id: id });
  if (error) throw new Error('Não foi possível encerrar o inventário.');
  revalidatePath(`/admin/biblioteca/inventarios/${id}`);
  revalidatePath('/admin/biblioteca/inventarios');
}
