'use server';

import { revalidatePath, revalidateTag } from 'next/cache';
import { unstable_cache } from "next/cache";
import { createServiceRoleClient } from '@/lib/supabase/service-role';
import { BIBLIOTECA_CSV_MAX_ROWS, BibliotecaCsvLimitError } from '@/lib/biblioteca/csv';
import { createClient } from '@/lib/supabase/server';
import { invalidateAdminBibliotecaCache } from "@/lib/admin/cache";
import { invalidateUserAreaCache } from '@/lib/areas/invalidate-user-area';
import { requireModuleAccess } from '@/lib/auth/permissions';
import { BibliotecaReportFilters, validateBibliotecaReportFilters } from '@/lib/biblioteca/report-filters';
import { normalizeBibliotecaReportDatasets, normalizeBibliotecaReportMetrics, type BibliotecaReportDataset, type BibliotecaReportMetric } from '@/lib/biblioteca/report-datasets';
import { deriveBibliotecaReportMetrics } from '@/lib/biblioteca/report-derived-metrics';
import { normalizeBibliotecaReportFormulas, type BibliotecaReportFormula } from '@/lib/biblioteca/report-formulas';
import { parseBibliotecaReportBreakdown, type BibliotecaReportBreakdown } from '@/lib/biblioteca/report-breakdowns';
import { getLibraryAssociationVigency, libraryAssociationVigencyLabels } from '@/lib/biblioteca/association-vigency';

export type BibliotecaCatalogSort = 'titulo' | 'isbn' | 'exemplares' | 'atualizado_em';
export type BibliotecaCatalogPageRow = {
  id: string;
  titulo: string;
  autor: string | null;
  categoria: string | null;
  publico: string | null;
  isbn: string | null;
  copias: number;
  atualizado_em: string | null;
  opac_visivel: boolean;
  destaque_opac: boolean;
  total: number;
};

export type BibliotecaCatalogVisibility = 'todas' | 'visiveis' | 'ocultas';
export type BibliotecaCatalogFeatured = 'todas' | 'destacadas' | 'nao_destacadas';

async function loadObras(page = 1, search?: string, sort: BibliotecaCatalogSort = 'titulo', direction: 'asc' | 'desc' = 'asc', visibility: BibliotecaCatalogVisibility = 'todas', featured: BibliotecaCatalogFeatured = 'todas') {
  const supabase = await createClient();
  const pageSize = 20;
  const { data, error } = await supabase.rpc('library_admin_catalog_page_v2', {
    p_page: page,
    p_search: search?.trim() || null,
    p_sort: sort,
    p_direction: direction,
    p_visibility: visibility,
    p_featured: featured,
  });

  if (error) {
    return { obras: [], total: 0, page, pageSize };
  }
  const rows = (data || []) as BibliotecaCatalogPageRow[];

  return {
    obras: rows,
    total: Number(rows[0]?.total || 0),
    page,
    pageSize,
  };
}

export async function getObras(page = 1, search?: string, sort: BibliotecaCatalogSort = 'titulo', direction: 'asc' | 'desc' = 'asc', visibility: BibliotecaCatalogVisibility = 'todas', featured: BibliotecaCatalogFeatured = 'todas') {
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
  const safeSort: BibliotecaCatalogSort = ['titulo', 'isbn', 'exemplares', 'atualizado_em'].includes(sort) ? sort : 'titulo';
  const safeDirection = direction === 'desc' ? 'desc' : 'asc';
  const safeVisibility: BibliotecaCatalogVisibility = ['todas', 'visiveis', 'ocultas'].includes(visibility) ? visibility : 'todas';
  const safeFeatured: BibliotecaCatalogFeatured = ['todas', 'destacadas', 'nao_destacadas'].includes(featured) ? featured : 'todas';
  const safePage = Number.isSafeInteger(page) ? Math.max(1, Math.min(page, 1_000_000)) : 1;
  return loadObras(safePage, search, safeSort, safeDirection, safeVisibility, safeFeatured);
}

export async function setBibliotecaOpacSettings(obraId: string, opacVisivel: boolean, destaqueOpac: boolean) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(obraId)) {
    throw new Error('Obra inválida.');
  }
  if (destaqueOpac && !opacVisivel) {
    throw new Error('Uma obra oculta não pode ficar em destaque na página inicial.');
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('library_set_work_opac_settings', {
    p_obra_id: obraId,
    p_opac_visivel: opacVisivel,
    p_destaque_opac: destaqueOpac,
  });
  if (error || data !== true) throw new Error('Não foi possível atualizar a exibição pública da obra.');
  invalidateAdminBibliotecaCache();
  revalidateTag('public-library-books', { expire: 0 });
  revalidatePath('/');
  revalidatePath('/biblioteca/livros');
  revalidatePath(`/biblioteca/livros/${obraId}`);
  revalidatePath('/admin/biblioteca');
  revalidatePath(`/admin/biblioteca/${obraId}`);
}

export async function getBibliotecaConfiguracoes() {
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
  const supabase = await createClient();
  const { data, error } = await supabase.from('biblioteca_configuracoes').select('*').eq('id', true).single();
  if (error) throw new Error('Não foi possível carregar as regras da Biblioteca.');
  return data;
}

export async function saveBibliotecaConfiguracoes(input: {
  prazo_padrao_dias?: number;
  max_renovacoes?: number;
  limite_emprestimos_pessoa?: number;
  exige_associacao_ativa?: boolean;
  multa_atraso_dia?: number;
  multa_atraso_maxima?: number;
  multa_carencia_dias?: number;
  lembretes_email_ativos?: boolean;
  lembrete_emprestimo_dias_antecedencia?: number;
  lembrete_associacao_dias_antecedencia?: number;
}) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  const configurableFields = new Set([
    'prazo_padrao_dias', 'max_renovacoes', 'limite_emprestimos_pessoa', 'exige_associacao_ativa',
    'multa_atraso_dia', 'multa_atraso_maxima', 'multa_carencia_dias', 'lembretes_email_ativos',
    'lembrete_emprestimo_dias_antecedencia', 'lembrete_associacao_dias_antecedencia',
  ]);
  if (Object.keys(input).length === 0 || Object.keys(input).some((key) => !configurableFields.has(key))
    || (input.prazo_padrao_dias !== undefined && (!Number.isInteger(input.prazo_padrao_dias) || input.prazo_padrao_dias < 1 || input.prazo_padrao_dias > 365))
    || (input.max_renovacoes !== undefined && (!Number.isInteger(input.max_renovacoes) || input.max_renovacoes < 0 || input.max_renovacoes > 20))
    || (input.limite_emprestimos_pessoa !== undefined && (!Number.isInteger(input.limite_emprestimos_pessoa) || input.limite_emprestimos_pessoa < 0 || input.limite_emprestimos_pessoa > 100))
    || (input.exige_associacao_ativa !== undefined && typeof input.exige_associacao_ativa !== 'boolean')
    || (input.multa_atraso_dia !== undefined && (!Number.isFinite(input.multa_atraso_dia) || input.multa_atraso_dia < 0))
    || (input.multa_atraso_maxima !== undefined && (!Number.isFinite(input.multa_atraso_maxima) || input.multa_atraso_maxima < 0))
    || (input.multa_carencia_dias !== undefined
      && (!Number.isInteger(input.multa_carencia_dias) || input.multa_carencia_dias < 0 || input.multa_carencia_dias > 365))
    || (input.lembrete_emprestimo_dias_antecedencia !== undefined
      && (!Number.isInteger(input.lembrete_emprestimo_dias_antecedencia)
        || input.lembrete_emprestimo_dias_antecedencia < 0 || input.lembrete_emprestimo_dias_antecedencia > 30))
    || (input.lembrete_associacao_dias_antecedencia !== undefined
      && (!Number.isInteger(input.lembrete_associacao_dias_antecedencia)
        || input.lembrete_associacao_dias_antecedencia < 0 || input.lembrete_associacao_dias_antecedencia > 90))
    || !Object.entries(input).some(([key, value]) => configurableFields.has(key) && value !== undefined)) {
    throw new Error('Uma regra de circulação está fora dos limites permitidos.');
  }
  const supabase = await createClient();
  const update: Record<string, unknown> = {
    atualizado_por: (await supabase.auth.getUser()).data.user?.id ?? null,
    atualizado_em: new Date().toISOString(),
  };
  if (input.prazo_padrao_dias !== undefined) update.prazo_padrao_dias = input.prazo_padrao_dias;
  if (input.max_renovacoes !== undefined) update.max_renovacoes = input.max_renovacoes;
  if (input.limite_emprestimos_pessoa !== undefined) update.limite_emprestimos_pessoa = input.limite_emprestimos_pessoa;
  if (input.exige_associacao_ativa !== undefined) update.exige_associacao_ativa = input.exige_associacao_ativa;
  if (input.multa_atraso_dia !== undefined) update.multa_atraso_dia = input.multa_atraso_dia;
  if (input.multa_atraso_maxima !== undefined) update.multa_atraso_maxima = input.multa_atraso_maxima;
  if (input.lembretes_email_ativos !== undefined) update.lembretes_email_ativos = input.lembretes_email_ativos;
  if (input.multa_carencia_dias !== undefined) update.multa_carencia_dias = input.multa_carencia_dias;
  if (input.lembrete_emprestimo_dias_antecedencia !== undefined) update.lembrete_emprestimo_dias_antecedencia = input.lembrete_emprestimo_dias_antecedencia;
  if (input.lembrete_associacao_dias_antecedencia !== undefined) update.lembrete_associacao_dias_antecedencia = input.lembrete_associacao_dias_antecedencia;
  const { error } = await supabase.from('biblioteca_configuracoes').update({
    ...update,
  }).eq('id', true);
  if (error) throw new Error('Não foi possível salvar as regras da Biblioteca.');
  revalidatePath('/admin/biblioteca');
  revalidatePath('/admin/biblioteca/regras');
}

export async function getBibliotecaDatasFechadas() {
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('biblioteca_datas_fechadas')
    .select('data, motivo, criado_em')
    .gte('data', new Date().toISOString().slice(0, 10))
    .order('data')
    .limit(100);
  if (error) throw new Error('Não foi possível carregar os fechamentos da Biblioteca.');
  return data ?? [];
}

export async function getBibliotecaRegrasCirculacao() {
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('biblioteca_listar_regras_circulacao');
  if (error) throw new Error('Não foi possível carregar as regras específicas de circulação.');
  return data ?? [];
}

export async function saveBibliotecaRegraCirculacao(formData: FormData) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  const id = String(formData.get('id') || '') || null;
  const tipoAssociacaoId = String(formData.get('tipo_associacao_id') || '') || null;
  const tipoMaterialId = String(formData.get('tipo_material_id') || '') || null;
  const colecaoId = String(formData.get('colecao_id') || '') || null;
  const prazoDias = Number(formData.get('prazo_dias'));
  const maxRenovacoes = Number(formData.get('max_renovacoes'));
  const limite = Number(formData.get('limite_emprestimos_pessoa'));
  if (!tipoAssociacaoId && !tipoMaterialId && !colecaoId) throw new Error('Escolha ao menos um escopo para a regra.');
  if (!Number.isInteger(prazoDias) || prazoDias < 1 || prazoDias > 365 || !Number.isInteger(maxRenovacoes) || maxRenovacoes < 0 || maxRenovacoes > 20 || !Number.isInteger(limite) || limite < 0 || limite > 100) throw new Error('Prazo, renovações ou limite inválido.');
  const supabase = await createClient();
  const { error } = await supabase.rpc('biblioteca_salvar_regra_circulacao', {
    p_id: id, p_tipo_associacao_id: tipoAssociacaoId, p_tipo_material_id: tipoMaterialId,
    p_colecao_id: colecaoId, p_prazo_dias: prazoDias, p_max_renovacoes: maxRenovacoes,
    p_limite_emprestimos_pessoa: limite,
  });
  if (error) throw new Error('Não foi possível salvar a regra específica de circulação.');
  revalidatePath('/admin/biblioteca/regras');
}

export async function removeBibliotecaRegraCirculacao(id: string) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error('Regra inválida.');
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('biblioteca_remover_regra_circulacao', { p_id: id });
  if (error || data !== true) throw new Error('Não foi possível remover a regra específica.');
  revalidatePath('/admin/biblioteca/regras');
}

export async function addBibliotecaDataFechada(data: string, motivo: string) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  const normalizedReason = motivo.trim();
  const parsedDate = /^\d{4}-\d{2}-\d{2}$/.test(data) ? new Date(`${data}T12:00:00`) : null;
  if (!parsedDate || Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== data
    || data < new Date().toISOString().slice(0, 10)
    || normalizedReason.length < 3 || normalizedReason.length > 200) {
    throw new Error('Informe uma data de hoje em diante e um motivo entre 3 e 200 caracteres.');
  }
  const supabase = await createClient();
  const { error } = await supabase.from('biblioteca_datas_fechadas').insert({
    data,
    motivo: normalizedReason,
    criado_por: (await supabase.auth.getUser()).data.user?.id ?? null,
  });
  if (error) throw new Error('Não foi possível registrar a data de fechamento.');
  revalidatePath('/admin/biblioteca/regras');
  revalidatePath('/admin/biblioteca/emprestimos/novo');
}

export async function removeBibliotecaDataFechada(data: string) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) throw new Error('Data de fechamento inválida.');
  const supabase = await createClient();
  const { error } = await supabase.from('biblioteca_datas_fechadas').delete().eq('data', data);
  if (error) throw new Error('Não foi possível remover a data de fechamento.');
  revalidatePath('/admin/biblioteca/regras');
  revalidatePath('/admin/biblioteca/emprestimos/novo');
}

export type BibliotecaReportPeriod = BibliotecaReportFilters;

function applyExemplarFilters<T extends { eq: (column: string, value: string) => T }>(query: T, filters: BibliotecaReportFilters) {
  let filtered = query;
  if (filters.locationId) filtered = filtered.eq('localizacao_id', filters.locationId);
  if (filters.subjectId) filtered = filtered.eq('obra.livro.catalogo_livro_assuntos.assunto_id', filters.subjectId);
  return filtered;
}

function applyLoanFilters<T extends { eq: (column: string, value: string) => T }>(query: T, filters: BibliotecaReportFilters) {
  let filtered = query;
  if (filters.locationId) filtered = filtered.eq('exemplares.localizacao_id', filters.locationId);
  if (filters.subjectId) filtered = filtered.eq('exemplares.obra.livro.catalogo_livro_assuntos.assunto_id', filters.subjectId);
  return filtered;
}

async function loadBibliotecaReport(period: BibliotecaReportPeriod) {
  const supabase = createServiceRoleClient();
  const today = new Date().toISOString().slice(0, 10);
  const subjectSelection = period.subjectId ? 'catalogo_livro_assuntos!inner(assunto_id)' : 'catalogo_livro_assuntos(assunto_id)';
  const loanSelection = `id, prazo_devolucao, pessoas(nome), exemplares!inner(codigo, localizacao_id, obra:obras!inner(titulo, livro:catalogo_livros!inner(${subjectSelection})))`;
  let openLoansQuery = applyLoanFilters((supabase as any).from('emprestimos').select(loanSelection, { count: 'exact' }).eq('status', 'em_aberto').order('prazo_devolucao').limit(200), period);
  let overdueLoansQuery = applyLoanFilters((supabase as any).from('emprestimos').select(loanSelection, { count: 'exact' }).eq('status', 'em_aberto').lt('prazo_devolucao', today).order('prazo_devolucao').limit(200), period);
  if (period.from) {
    openLoansQuery = openLoansQuery.gte('data_retirada', period.from);
    overdueLoansQuery = overdueLoansQuery.gte('data_retirada', period.from);
  }
  if (period.to) {
    openLoansQuery = openLoansQuery.lte('data_retirada', period.to);
    overdueLoansQuery = overdueLoansQuery.lte('data_retirada', period.to);
  }
  let obrasQuery = supabase.from('obras').select(`id,livro:catalogo_livros!inner(${subjectSelection})`, { count: 'exact', head: true }).eq('ativo', true);
  if (period.subjectId) obrasQuery = obrasQuery.eq('livro.catalogo_livro_assuntos.assunto_id', period.subjectId);
  const exemplarQuery = () => applyExemplarFilters(
    (supabase as any).from('exemplares').select(`id,obra:obras!inner(livro:catalogo_livros!inner(${subjectSelection}))`, { count: 'exact', head: true }),
    period,
  );
  const { data: situationRows, error: situationError } = await (supabase as any)
    .from('biblioteca_situacoes_exemplares').select('codigo,impede_emprestimo,controlado_circulacao').eq('ativo', true);
  if (situationError) throw new Error('Não foi possível carregar as situações do acervo.');
  const loanableCodes = (situationRows ?? []).filter((row: { impede_emprestimo: boolean; controlado_circulacao: boolean }) => !row.impede_emprestimo && !row.controlado_circulacao).map((row: { codigo: string }) => row.codigo);
  const maintenanceCodes = (situationRows ?? []).filter((row: { codigo: string; impede_emprestimo: boolean; controlado_circulacao: boolean }) => row.impede_emprestimo && !row.controlado_circulacao && !['danificado', 'perdido'].includes(row.codigo)).map((row: { codigo: string }) => row.codigo);
  const [obras, exemplares, disponiveis, emprestados, reservados, manutencao, emprestimos, atrasados, reservas, associados, multas] = await Promise.all([
    obrasQuery,
    exemplarQuery(),
    loanableCodes.length ? exemplarQuery().in('situacao', loanableCodes) : Promise.resolve({ count: 0, error: null }),
    exemplarQuery().eq('situacao', 'emprestado'),
    exemplarQuery().eq('situacao', 'reservado'),
    exemplarQuery().in('situacao', ['danificado', 'perdido', ...maintenanceCodes]),
    openLoansQuery,
    overdueLoansQuery,
    supabase.from('reservas').select('id', { count: 'exact', head: true }).eq('status', 'aguardando'),
    supabase.from('biblioteca_associacoes').select('id', { count: 'exact', head: true })
      .eq('status', 'ativo').lte('inicio_em', today).or(`fim_em.is.null,fim_em.gte.${today}`),
    supabase.from('biblioteca_multas').select('id', { count: 'exact', head: true }).eq('status', 'pendente'),
  ]);
  const errors = [obras, exemplares, disponiveis, emprestados, reservados, manutencao, emprestimos, atrasados, reservas, associados, multas].filter((result) => result.error);
  if (errors.length) throw new Error('Não foi possível gerar o relatório da Biblioteca.');
  const result = {
    geradoEm: new Date().toISOString(),
    obrasAtivas: obras.count ?? 0,
    exemplaresTotal: exemplares.count ?? 0,
    exemplaresDisponiveis: disponiveis.count ?? 0,
    exemplaresEmprestados: emprestados.count ?? 0,
    exemplaresReservados: reservados.count ?? 0,
    exemplaresDanificadosOuPerdidos: manutencao.count ?? 0,
    emprestimosAbertos: emprestimos.data ?? [],
    emprestimosAbertosCount: emprestimos.count ?? 0,
    emprestimosAtrasados: atrasados.data ?? [],
    emprestimosAtrasadosCount: atrasados.count ?? 0,
    reservasAguardando: reservas.count ?? 0,
    associadosAtivos: associados.count ?? 0,
    multasPendentes: multas.count ?? 0,
  };
  return { ...result, ...deriveBibliotecaReportMetrics(result) };
}

const getBibliotecaReportCached = unstable_cache(loadBibliotecaReport, ['admin-biblioteca-report'], { revalidate: 60, tags: ['admin-biblioteca'] });

export async function getBibliotecaRelatorio(period: BibliotecaReportPeriod = {}) {
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
  validateBibliotecaReportFilters(period);
  return getBibliotecaReportCached(period);
}

export async function getBibliotecaRelatorioAgregado(
  dimension: BibliotecaReportBreakdown | null,
  filters: BibliotecaReportPeriod = {},
) {
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
  validateBibliotecaReportFilters(filters);
  if (!dimension) return [] as Array<{ label: string; obras: number; exemplares: number }>;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('library_report_breakdown', {
    p_dimension: dimension,
    p_location_id: filters.locationId || null,
    p_subject_id: filters.subjectId || null,
  });
  if (error) throw new Error('Não foi possível agregar o relatório da Biblioteca.');
  return ((data ?? []) as Array<{ label: string; obras: number; exemplares: number }>).map((row) => ({
    label: row.label,
    obras: Number(row.obras) || 0,
    exemplares: Number(row.exemplares) || 0,
  }));
}

export async function getBibliotecaRelatorioTendencia(filters: BibliotecaReportPeriod = {}) {
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
  validateBibliotecaReportFilters(filters);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('library_report_monthly_trend', {
    p_data_inicio: filters.from || null,
    p_data_fim: filters.to || null,
    p_location_id: filters.locationId || null,
    p_subject_id: filters.subjectId || null,
  });
  if (error) throw new Error('Não foi possível carregar a tendência mensal da Biblioteca.');
  return ((data ?? []) as Array<{ mes: string; emprestimos: number; devolucoes: number }>).map((row) => ({
    mes: row.mes,
    emprestimos: Number(row.emprestimos) || 0,
    devolucoes: Number(row.devolucoes) || 0,
  }));
}

export async function getBibliotecaRelatorioAssociacao(filters: BibliotecaReportPeriod = {}) {
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
  validateBibliotecaReportFilters(filters);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('library_report_association_breakdown', {
    p_data_inicio: filters.from || null,
    p_data_fim: filters.to || null,
    p_location_id: filters.locationId || null,
    p_subject_id: filters.subjectId || null,
  });
  if (error) throw new Error('Não foi possível carregar a circulação por associação.');
  return ((data ?? []) as Array<{ grupo: string; emprestimos: number; pessoas: number; devolvidos: number; em_aberto: number; atrasados: number }>).map((row) => ({
    grupo: row.grupo,
    emprestimos: Number(row.emprestimos) || 0,
    pessoas: Number(row.pessoas) || 0,
    devolvidos: Number(row.devolvidos) || 0,
    em_aberto: Number(row.em_aberto) || 0,
    atrasados: Number(row.atrasados) || 0,
  }));
}

export async function getBibliotecaRelatorioFinanceiro(filters: BibliotecaReportPeriod = {}) {
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
  validateBibliotecaReportFilters(filters);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('library_report_financial_summary', {
    p_data_inicio: filters.from || null,
    p_data_fim: filters.to || null,
    p_location_id: filters.locationId || null,
    p_subject_id: filters.subjectId || null,
  });
  if (error) throw new Error('Não foi possível carregar o resumo financeiro da Biblioteca.');
  const row = (data ?? [])[0] as Record<string, unknown> | undefined;
  return {
    multasGeradas: Number(row?.multas_geradas) || 0,
    valorMultasGeradas: Number(row?.valor_multas_geradas) || 0,
    multasPendentes: Number(row?.multas_pendentes) || 0,
    valorMultasPendentes: Number(row?.valor_multas_pendentes) || 0,
    recebimentos: Number(row?.recebimentos) || 0,
    valorRecebido: Number(row?.valor_recebido) || 0,
  };
}

export async function getBibliotecaRelatorioInventario(filters: BibliotecaReportPeriod = {}) {
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
  validateBibliotecaReportFilters(filters);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('library_report_inventory_summary', {
    p_data_inicio: filters.from || null,
    p_data_fim: filters.to || null,
    p_location_id: filters.locationId || null,
    p_subject_id: filters.subjectId || null,
  });
  if (error) throw new Error('Não foi possível carregar o resumo de inventário da Biblioteca.');
  return ((data ?? []) as Array<Record<string, unknown>>).map((row) => ({
    estado: String(row.estado),
    sessoes: Number(row.sessoes) || 0,
    exemplares_esperados: Number(row.exemplares_esperados) || 0,
    localizados: Number(row.localizados) || 0,
    nao_localizados: Number(row.nao_localizados) || 0,
    extras: Number(row.extras) || 0,
    pendentes: Number(row.pendentes) || 0,
  }));
}

export async function getBibliotecaRelatorioSeriados(filters: BibliotecaReportPeriod = {}) {
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
  validateBibliotecaReportFilters(filters);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('biblioteca_seriado_desempenho_fornecedor', {
    p_data_inicio: filters.from || null,
    p_data_fim: filters.to || null,
  });
  if (error) throw new Error('Não foi possível carregar o resumo de periódicos da Biblioteca.');
  return ((data ?? []) as Array<Record<string, unknown>>).map((row) => ({
    fornecedor: String(row.fornecedor ?? 'Sem fornecedor'),
    assinaturas: Number(row.assinaturas) || 0,
    fasciculos_esperados: Number(row.fasciculos_esperados) || 0,
    recebidos: Number(row.recebidos) || 0,
    pendentes: Number(row.pendentes) || 0,
    atrasados: Number(row.atrasados) || 0,
    taxa_recebimento: Number(row.taxa_recebimento) || 0,
    atraso_medio_dias: row.atraso_medio_dias == null ? null : Number(row.atraso_medio_dias),
    atraso_mediano_dias: row.atraso_mediano_dias == null ? null : Number(row.atraso_mediano_dias),
  }));
}

export async function getBibliotecaRelatorioAquisicoes(filters: BibliotecaReportPeriod = {}) {
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
  validateBibliotecaReportFilters(filters);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('library_report_acquisitions_summary', {
    p_data_inicio: filters.from || null,
    p_data_fim: filters.to || null,
  });
  if (error) throw new Error('Não foi possível carregar o resumo operacional de aquisições.');
  return ((data ?? []) as Array<Record<string, unknown>>).map((row) => ({
    status: String(row.status),
    pedidos: Number(row.pedidos) || 0,
    itens: Number(row.itens) || 0,
    quantidade_solicitada: Number(row.quantidade_solicitada) || 0,
    quantidade_recebida: Number(row.quantidade_recebida) || 0,
  }));
}

export async function getBibliotecaEmprestimosParaExportacao(period: BibliotecaReportPeriod = {}) {
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
  validateBibliotecaReportFilters(period);
  const supabase = createServiceRoleClient();
  const pageSize = 1000;
  const loans: Array<{
    data_retirada: string;
    prazo_devolucao: string;
    pessoas?: { nome?: string | null } | null;
    exemplares?: { codigo?: string | null; obra?: { titulo?: string | null } | null } | null;
  }> = [];

  for (let start = 0; ; start += pageSize) {
    let query = applyLoanFilters((supabase as any).from('emprestimos')
      .select(`prazo_devolucao, data_retirada, pessoas(nome), exemplares!inner(codigo, localizacao_id, obra:obras!inner(titulo, livro:catalogo_livros!inner(${period.subjectId ? 'catalogo_livro_assuntos!inner(assunto_id)' : 'catalogo_livro_assuntos(assunto_id)'})))`)
      .eq('status', 'em_aberto')
      .order('prazo_devolucao'), period);
    if (period.from) query = query.gte('data_retirada', period.from);
    if (period.to) query = query.lte('data_retirada', period.to);
    const { data, error } = await query.range(start, start + pageSize - 1);
    if (error) throw new Error('Não foi possível exportar os empréstimos da Biblioteca.');
    if (loans.length + (data?.length ?? 0) + 1 > BIBLIOTECA_CSV_MAX_ROWS) throw new BibliotecaCsvLimitError();
    loans.push(...((data ?? []) as unknown as typeof loans));
    if (!data || data.length < pageSize) return loans;
  }
}

export async function getBibliotecaCirculacaoLista(input: BibliotecaReportPeriod & {
  status: 'atrasados' | 'abertos';
  busca?: string;
  page?: number;
  pageSize?: number;
}) {
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
  const period = { from: input.from, to: input.to, locationId: input.locationId, subjectId: input.subjectId };
  validateBibliotecaReportFilters(period);
  const status = input.status === 'atrasados' ? 'atrasados' : 'abertos';
  const pageSize = Math.max(1, Math.min(Math.floor(input.pageSize ?? 25) || 25, 1000));
  const page = Math.max(1, Math.min(Math.floor(input.page ?? 1) || 1, 100_000));
  const search = (input.busca ?? '').trim().replace(/[%_]/g, '').slice(0, 120);
  const supabase = createServiceRoleClient();
  const subjectSelection = period.subjectId ? 'catalogo_livro_assuntos!inner(assunto_id)' : 'catalogo_livro_assuntos(assunto_id)';
  const selection = `id,pessoa_id,exemplar_id,data_retirada,prazo_devolucao,pessoas(nome),exemplares!inner(codigo,localizacao_id,obra:obras!inner(titulo,livro:catalogo_livros!inner(${subjectSelection})))`;
  const loanQuery = () => {
    let query = applyLoanFilters(
      (supabase as any).from('emprestimos').select(selection)
        .eq('status', 'em_aberto').order('prazo_devolucao', { ascending: true }),
      period,
    );
    if (status === 'atrasados') query = query.lt('prazo_devolucao', new Date().toISOString().slice(0, 10));
    if (period.from) query = query.gte('data_retirada', period.from);
    if (period.to) query = query.lte('data_retirada', period.to);
    return query;
  };

  if (search) {
    const pattern = `%${search}%`;
    const matches = await Promise.all([
      supabase.from('pessoas').select('id').ilike('nome', pattern).limit(501),
      supabase.from('pessoas').select('id').ilike('email', pattern).limit(501),
      supabase.from('exemplares').select('id').ilike('codigo', pattern).limit(501),
      supabase.from('obras').select('id').ilike('titulo', pattern).limit(501),
    ]);
    if (matches.some((result) => result.error)) throw new Error('Não foi possível pesquisar as pessoas, obras ou exemplares.');
    if (matches.some((result) => (result.data?.length ?? 0) > 500)) throw new Error('Busca ampla demais. Informe mais caracteres.');
    const personIds = [...new Set([...(matches[0].data ?? []), ...(matches[1].data ?? [])].map((row) => row.id))];
    const copyIds = (matches[2].data ?? []).map((row) => row.id);
    const workIds = (matches[3].data ?? []).map((row) => row.id);
    let copiesForWorks: string[] = [];
    if (workIds.length) {
      const workCopies = await supabase.from('exemplares').select('id').in('obra_id', workIds).limit(501);
      if (workCopies.error) throw new Error('Não foi possível pesquisar exemplares das obras encontradas.');
      if ((workCopies.data?.length ?? 0) > 500) throw new Error('Busca ampla demais. Informe mais caracteres.');
      copiesForWorks = (workCopies.data ?? []).map((row) => row.id);
    }
    const allCopyIds = [...new Set([...copyIds, ...copiesForWorks])];
    if (personIds.length + allCopyIds.length > 500) throw new Error('Busca ampla demais. Informe mais caracteres.');
    if (!personIds.length && !allCopyIds.length) return { loans: [], total: 0, page, pageSize };

    const matchingLoans: any[] = [];
    for (const [column, ids] of [['pessoa_id', personIds], ['exemplar_id', allCopyIds]] as const) {
      for (let index = 0; index < ids.length; index += 100) {
        const { data, error } = await loanQuery().in(column, ids.slice(index, index + 100)).limit(501);
        if (error) throw new Error('Não foi possível carregar os empréstimos encontrados.');
        if ((data?.length ?? 0) > 500) throw new Error('Busca ampla demais. Informe mais caracteres.');
        matchingLoans.push(...(data ?? []));
      }
    }
    const uniqueLoans = [...new Map(matchingLoans.map((loan) => [loan.id, loan])).values()]
      .sort((left, right) => left.prazo_devolucao.localeCompare(right.prazo_devolucao) || left.id.localeCompare(right.id));
    const start = (page - 1) * pageSize;
    return { loans: uniqueLoans.slice(start, start + pageSize), total: uniqueLoans.length, page, pageSize };
  }

  const query = applyLoanFilters(
    (supabase as any).from('emprestimos').select(selection, { count: 'exact' })
      .eq('status', 'em_aberto').order('prazo_devolucao', { ascending: true }),
    period,
  );
  let filtered = query;
  if (status === 'atrasados') filtered = filtered.lt('prazo_devolucao', new Date().toISOString().slice(0, 10));
  if (period.from) filtered = filtered.gte('data_retirada', period.from);
  if (period.to) filtered = filtered.lte('data_retirada', period.to);
  const start = (page - 1) * pageSize;
  const { data, count, error } = await filtered.range(start, start + pageSize - 1);
  if (error) throw new Error('Não foi possível carregar a lista de circulação.');
  return { loans: data ?? [], total: count ?? 0, page, pageSize };
}

export async function getBibliotecaRelatoriosSalvos() {
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
  const supabase = await createClient();
  const { data, error } = await (supabase as any).from('biblioteca_relatorios_salvos')
    .select('id,nome,filtros,criado_em,atualizado_em')
    .order('atualizado_em', { ascending: false });
  if (error) throw new Error('Não foi possível carregar os relatórios salvos.');
  return (data ?? []).map((row: { id: string; nome: string; filtros: Record<string, unknown>; criado_em: string; atualizado_em: string }) => ({ ...row, filtros: { ...row.filtros, datasets: normalizeBibliotecaReportDatasets(row.filtros.datasets), metrics: normalizeBibliotecaReportMetrics(row.filtros.metrics), formulas: normalizeBibliotecaReportFormulas(row.filtros.formulas), breakdown: parseBibliotecaReportBreakdown(row.filtros.breakdown) } })) as Array<{ id: string; nome: string; filtros: BibliotecaReportPeriod & { datasets: BibliotecaReportDataset[]; metrics: BibliotecaReportMetric[]; formulas: BibliotecaReportFormula[]; breakdown: BibliotecaReportBreakdown | null }; criado_em: string; atualizado_em: string }>;
}

export async function saveBibliotecaRelatorioSalvo(input: { nome: string; filtros: BibliotecaReportPeriod & { datasets?: BibliotecaReportDataset[]; metrics?: BibliotecaReportMetric[]; formulas?: BibliotecaReportFormula[]; breakdown?: BibliotecaReportBreakdown | null } }) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  const nome = input.nome.trim();
  if (nome.length < 3 || nome.length > 80) throw new Error('O nome deve ter de 3 a 80 caracteres.');
  validateBibliotecaReportFilters(input.filtros);
  const datasets = normalizeBibliotecaReportDatasets(input.filtros.datasets);
  const metrics = normalizeBibliotecaReportMetrics(input.filtros.metrics);
  const formulas = normalizeBibliotecaReportFormulas(input.filtros.formulas);
  const breakdown = parseBibliotecaReportBreakdown(input.filtros.breakdown);
  const supabase = await createClient();
  const userId = (await supabase.auth.getUser()).data.user?.id;
  if (!userId) throw new Error('Sessão inválida. Entre novamente.');
  const { error } = await (supabase as any).from('biblioteca_relatorios_salvos').insert({
    criado_por: userId,
    nome,
    filtros: { from: input.filtros.from, to: input.filtros.to, locationId: input.filtros.locationId, subjectId: input.filtros.subjectId, datasets, metrics, formulas, ...(breakdown ? { breakdown } : {}) },
    atualizado_em: new Date().toISOString(),
  });
  if (error) throw new Error('Não foi possível salvar o relatório.');
  revalidatePath('/admin/biblioteca/relatorios');
  revalidatePath('/admin/biblioteca/relatorios/salvos');
}

export async function deleteBibliotecaRelatorioSalvo(id: string) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    throw new Error('Relatório inválido.');
  }
  const supabase = await createClient();
  const { error } = await (supabase as any).from('biblioteca_relatorios_salvos').delete().eq('id', id);
  if (error) throw new Error('Não foi possível excluir o relatório salvo.');
  revalidatePath('/admin/biblioteca/relatorios/salvos');
}

export async function getBibliotecaMultas() {
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
  const supabase = await createClient();
  const { data, error } = await supabase.from('biblioteca_multas')
    .select('id, emprestimo_id, pessoa_id, dias_atraso, valor_diario, valor_total, status, criada_em, paga_em, biblioteca_multa_pagamentos(id,valor,forma_pagamento,registrado_em), pessoas(nome)')
    .order('criada_em', { ascending: false });
  if (error) return [];
  return data ?? [];
}

export async function getObraById(id: string) {
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('obras')
    .select(
      `
      *,
      exemplares (id, codigo, conservacao, localizacao, origem, situacao, fornecedor, numero_pedido, data_pedido, data_recebimento, numero_fatura, data_fatura, preco_aquisicao)
    `
    )
    .eq('id', id)
    .single();

  if (error || !data) {
    return null;
  }

  const { data: catalogReferences } = await supabase
    .from('catalogo_livros')
    .select('autor_principal_id, editora_id, assunto_principal_id, tipo_material_id, colecao_id, idioma_id, serie_id, local_publicacao_id, edicao, ano_publicacao, descricao_fisica, classificacao, numero_chamada, opac_visivel, destaque_opac, catalogo_livro_autores(autor_id, ordem)')
    .eq('id', data.livro_id)
    .maybeSingle();
  return { ...data, catalogReferences };
}

async function resolveCatalogReferenceName(
  supabase: Awaited<ReturnType<typeof createClient>>,
  table: 'catalogo_autores' | 'catalogo_editoras' | 'catalogo_assuntos' | 'catalogo_locais_publicacao' | 'biblioteca_localizacoes' | 'biblioteca_fornecedores' | 'catalogo_tipos_materiais' | 'catalogo_colecoes' | 'catalogo_idiomas' | 'catalogo_series',
  id: string | null | undefined,
  allowInactive = false
) {
  if (!id) return null;
  let query = supabase.from(table).select('id,nome').eq('id', id);
  if (!allowInactive) query = query.eq('ativo', true);
  const { data, error } = await query.maybeSingle();
  if (error || !data) throw new Error('Uma das autoridades selecionadas está indisponível.');
  return data.nome;
}

function validPublicationDetails(details: { edicao?: string; ano_publicacao?: number | null; descricao_fisica?: string; classificacao?: string; numero_chamada?: string }) {
  const edition = details.edicao?.trim();
  const physical = details.descricao_fisica?.trim();
  const year = details.ano_publicacao;
  return (!edition || edition.length <= 80)
    && (!physical || physical.length <= 240)
    && (!details.classificacao || details.classificacao.trim().length <= 80)
    && (!details.numero_chamada || details.numero_chamada.trim().length <= 120)
    && (year == null || (Number.isInteger(year) && year >= 1000 && year <= 2200));
}

export async function createObra(formData: {
  titulo: string;
  autor?: string;
  editora?: string;
  isbn?: string;
  categoria?: string;
  sinopse?: string;
  capa_url?: string;
  publico?: string;
  autor_ids?: string[];
  editora_id?: string;
  assunto_id?: string;
  tipo_material_id?: string;
  colecao_id?: string;
  idioma_id?: string;
  serie_id?: string;
  local_publicacao_id?: string | null;
  edicao?: string;
  ano_publicacao?: number;
  descricao_fisica?: string;
  classificacao?: string;
  numero_chamada?: string;
}) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  if ((formData.autor && formData.autor.trim().length > 200) || (formData.editora && formData.editora.trim().length > 200)) return null;
  if (!validPublicationDetails(formData)) return null;
  const supabase = await createClient();
  const authorIds = [...new Set(formData.autor_ids ?? [])];
  const authorNames = authorIds.length
    ? await Promise.all(authorIds.map((id) => resolveCatalogReferenceName(supabase, 'catalogo_autores', id)))
    : [];
  const editorName = await resolveCatalogReferenceName(supabase, 'catalogo_editoras', formData.editora_id);
  const subjectName = await resolveCatalogReferenceName(supabase, 'catalogo_assuntos', formData.assunto_id);
  await resolveCatalogReferenceName(supabase, 'catalogo_locais_publicacao', formData.local_publicacao_id);
  const { data, error } = await supabase.rpc('library_create_work', {
    p_titulo: formData.titulo,
    p_autor: authorNames[0] ?? formData.autor ?? null,
    p_editora: editorName ?? formData.editora ?? null,
    p_isbn: formData.isbn || null,
    p_categoria: subjectName ?? formData.categoria ?? null,
    p_sinopse: formData.sinopse || null,
    p_capa_url: formData.capa_url || null,
    p_publico: formData.publico || 'adulto',
  });

  if (error) {
    return null;
  }

  if (formData.autor_ids !== undefined || formData.editora_id !== undefined || formData.assunto_id !== undefined || formData.tipo_material_id !== undefined || formData.colecao_id !== undefined || formData.idioma_id !== undefined || formData.serie_id !== undefined) {
    const { error: authorityError } = await supabase.rpc('library_set_work_catalog_metadata', {
      p_obra_id: data.id,
      p_autor_ids: authorIds,
      p_editora_id: formData.editora_id || null,
      p_assunto_id: formData.assunto_id || null,
      p_tipo_material_id: formData.tipo_material_id || null,
      p_colecao_id: formData.colecao_id || null,
      p_idioma_id: formData.idioma_id || null,
      p_serie_id: formData.serie_id || null,
    });
    if (authorityError) return null;
  }
  if (formData.edicao || formData.ano_publicacao || formData.descricao_fisica || formData.classificacao || formData.numero_chamada) {
    const { error: publicationError } = await supabase.rpc('library_set_work_publication_details', {
      p_obra_id: data.id,
      p_edicao: formData.edicao || null,
      p_ano_publicacao: formData.ano_publicacao || null,
      p_descricao_fisica: formData.descricao_fisica || null,
      p_classificacao: formData.classificacao || null,
      p_numero_chamada: formData.numero_chamada || null,
    });
    if (publicationError) return null;
  }
  if (formData.local_publicacao_id !== undefined) {
    const { error: placeError } = await supabase.rpc('library_set_work_publication_place', { p_obra_id: data.id, p_place_id: formData.local_publicacao_id || null });
    if (placeError) return null;
  }

  invalidateAdminBibliotecaCache();
  invalidateUserAreaCache();
  return data;
}

export async function updateObra(
  id: string,
  formData: {
    titulo?: string;
    autor?: string;
    editora?: string;
    isbn?: string;
    categoria?: string;
    sinopse?: string;
    capa_url?: string;
    publico?: string;
    autor_ids?: string[];
    editora_id?: string;
    assunto_id?: string;
    tipo_material_id?: string;
    colecao_id?: string;
    idioma_id?: string;
    serie_id?: string;
    local_publicacao_id?: string | null;
    edicao?: string;
    ano_publicacao?: number | null;
    descricao_fisica?: string;
    classificacao?: string;
    numero_chamada?: string;
  }
) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  if (!validPublicationDetails(formData)) return { success: false };
  const supabase = await createClient();
  const authorIds = [...new Set(formData.autor_ids ?? [])];
  const authorNames = authorIds.length
    ? await Promise.all(authorIds.map((id) => resolveCatalogReferenceName(supabase, 'catalogo_autores', id)))
    : [];
  const editorName = await resolveCatalogReferenceName(supabase, 'catalogo_editoras', formData.editora_id);
  const subjectName = await resolveCatalogReferenceName(supabase, 'catalogo_assuntos', formData.assunto_id);
  const { data, error } = await supabase.rpc('library_update_work', {
    p_obra_id: id,
    p_titulo: formData.titulo ?? '',
    p_autor: authorNames[0] ?? formData.autor ?? null,
    p_editora: editorName ?? formData.editora ?? null,
    p_isbn: formData.isbn || null,
    p_categoria: subjectName ?? formData.categoria ?? null,
    p_sinopse: formData.sinopse || null,
    p_capa_url: formData.capa_url || null,
    p_publico: formData.publico || null,
  });

  if (error || data !== true) {
    return { success: false };
  }

  if (formData.autor_ids !== undefined || formData.editora_id !== undefined || formData.assunto_id !== undefined || formData.tipo_material_id !== undefined || formData.colecao_id !== undefined || formData.idioma_id !== undefined || formData.serie_id !== undefined) {
    const { error: authorityError } = await supabase.rpc('library_set_work_catalog_metadata', {
      p_obra_id: id,
      p_autor_ids: authorIds,
      p_editora_id: formData.editora_id || null,
      p_assunto_id: formData.assunto_id || null,
      p_tipo_material_id: formData.tipo_material_id || null,
      p_colecao_id: formData.colecao_id || null,
      p_idioma_id: formData.idioma_id || null,
      p_serie_id: formData.serie_id || null,
    });
    if (authorityError) return { success: false };
  }
  if (formData.edicao !== undefined || formData.ano_publicacao !== undefined || formData.descricao_fisica !== undefined || formData.classificacao !== undefined || formData.numero_chamada !== undefined) {
    const { error: publicationError } = await supabase.rpc('library_set_work_publication_details', {
      p_obra_id: id,
      p_edicao: formData.edicao || null,
      p_ano_publicacao: formData.ano_publicacao ?? null,
      p_descricao_fisica: formData.descricao_fisica || null,
      p_classificacao: formData.classificacao || null,
      p_numero_chamada: formData.numero_chamada || null,
    });
    if (publicationError) return { success: false };
  }
  if (formData.local_publicacao_id !== undefined) {
    const { error: placeError } = await supabase.rpc('library_set_work_publication_place', { p_obra_id: id, p_place_id: formData.local_publicacao_id || null });
    if (placeError) return { success: false };
  }

  invalidateAdminBibliotecaCache();
  invalidateUserAreaCache();
  return { success: true };
}

export async function toggleObraStatus(id: string, ativo: boolean) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('library_set_work_active', {
    p_obra_id: id,
    p_ativo: ativo,
  });

  if (error || data !== true) {
    return { success: false };
  }

  invalidateAdminBibliotecaCache();
  invalidateUserAreaCache();
  return { success: true };
}

export async function getExemplarById(id: string) {
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('exemplares')
    .select(
      `
      *,
      obra:obras (id, titulo, autor),
      emprestimo_ativo:emprestimos(id, pessoa_id, data_retirada, prazo_devolucao, pessoas(nome))
    `
    )
    .eq('id', id)
    .single();

  if (error) {
    return null;
  }

  return data;
}

export async function createExemplar(formData: {
  obra_id: string;
  codigo: string;
  conservacao?: string;
  localizacao?: string;
  localizacao_id?: string;
  origem?: string;
  fornecedor?: string;
  fornecedor_id?: string;
  numero_pedido?: string;
  data_pedido?: string;
  data_recebimento?: string;
  numero_fatura?: string;
  data_fatura?: string;
  preco_aquisicao?: string;
}) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  if (!validAcquisitionDetails(formData)) return null;
  const supabase = await createClient();
  const locationName = formData.localizacao_id
    ? await resolveCatalogReferenceName(supabase, 'biblioteca_localizacoes', formData.localizacao_id)
    : formData.localizacao || null;
  const supplierName = await resolveCatalogReferenceName(supabase, 'biblioteca_fornecedores', formData.fornecedor_id);

  const { data, error } = await supabase
    .from('exemplares')
    .insert([
      {
        obra_id: formData.obra_id,
        codigo: formData.codigo,
        conservacao: formData.conservacao || null,
        localizacao: locationName,
        origem: formData.origem || 'acervo',
        situacao: 'disponivel',
        fornecedor: supplierName,
        numero_pedido: formData.numero_pedido?.trim() || null,
        data_pedido: formData.data_pedido || null,
        data_recebimento: formData.data_recebimento || null,
        numero_fatura: formData.numero_fatura?.trim() || null,
        data_fatura: formData.data_fatura || null,
        preco_aquisicao: formData.preco_aquisicao ? formData.preco_aquisicao.replace(',', '.') : null,
      },
    ])
    .select()
    .single();

  if (error) {
    return null;
  }

  invalidateAdminBibliotecaCache();
  invalidateUserAreaCache();
  return data;
}

export async function generateExemplarsByPattern(formData: {
  obra_id: string;
  padrao_id: string;
  quantidade: number;
  localizacao_id?: string;
  conservacao?: string;
  origem?: string;
}) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(formData.obra_id)
    || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(formData.padrao_id)
    || !Number.isInteger(formData.quantidade) || formData.quantidade < 1 || formData.quantidade > 500) {
    return null;
  }
  const supabase = await createClient();
  const { data, error } = await (supabase as any).rpc('biblioteca_gerar_exemplares_por_padrao', {
    p_obra_id: formData.obra_id,
    p_padrao_id: formData.padrao_id,
    p_quantidade: formData.quantidade,
    p_localizacao_id: formData.localizacao_id || null,
    p_conservacao: formData.conservacao || null,
    p_origem: formData.origem || 'acervo',
  });
  if (error) return null;
  invalidateAdminBibliotecaCache();
  invalidateUserAreaCache();
  return (data ?? []) as Array<{ exemplar_id: string; codigo: string }>;
}

export async function updateExemplar(
  id: string,
  formData: {
    conservacao?: string;
    localizacao?: string;
    localizacao_id?: string;
    origem?: string;
    situacao?: string;
    fornecedor?: string;
    fornecedor_id?: string;
    numero_pedido?: string;
    data_pedido?: string;
    data_recebimento?: string;
    numero_fatura?: string;
    data_fatura?: string;
    preco_aquisicao?: string;
  }
) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  if (!validAcquisitionDetails(formData)) return { success: false };
  const supabase = await createClient();
  if (formData.situacao) {
    const { data: situation, error: situationError } = await (supabase as any).from('biblioteca_situacoes_exemplares')
      .select('codigo,ativo,controlado_circulacao').eq('codigo', formData.situacao).maybeSingle();
    if (situationError || !situation || !situation.ativo || situation.controlado_circulacao) return { success: false };
  }
  const locationName = formData.localizacao_id !== undefined
    ? await resolveCatalogReferenceName(supabase, 'biblioteca_localizacoes', formData.localizacao_id || undefined)
    : formData.localizacao;
  const supplierName = formData.fornecedor_id !== undefined
    ? await resolveCatalogReferenceName(supabase, 'biblioteca_fornecedores', formData.fornecedor_id || undefined, true)
    : formData.fornecedor;
  const { localizacao_id: _locationId, fornecedor: _supplierName, fornecedor_id: _supplierId, numero_pedido, data_pedido, data_recebimento, numero_fatura, data_fatura, preco_aquisicao, ...otherFields } = formData;
  const acquisitionFields: Record<string, string | null> = {};
  if (formData.fornecedor_id !== undefined || formData.fornecedor !== undefined) acquisitionFields.fornecedor = supplierName?.trim() || null;
  if (formData.fornecedor_id !== undefined) acquisitionFields.fornecedor_id = formData.fornecedor_id || null;
  if (numero_pedido !== undefined) acquisitionFields.numero_pedido = numero_pedido.trim() || null;
  if (data_pedido !== undefined) acquisitionFields.data_pedido = data_pedido || null;
  if (data_recebimento !== undefined) acquisitionFields.data_recebimento = data_recebimento || null;
  if (numero_fatura !== undefined) acquisitionFields.numero_fatura = numero_fatura.trim() || null;
  if (data_fatura !== undefined) acquisitionFields.data_fatura = data_fatura || null;
  if (preco_aquisicao !== undefined) acquisitionFields.preco_aquisicao = preco_aquisicao ? preco_aquisicao.replace(',', '.') : null;

  const { error } = await supabase
    .from('exemplares')
    .update({
      ...otherFields,
      ...acquisitionFields,
      ...(formData.localizacao_id !== undefined ? { localizacao: locationName } : {}),
    })
    .eq('id', id);

  if (error) {
    return { success: false };
  }

  invalidateAdminBibliotecaCache();
  invalidateUserAreaCache();
  return { success: true };
}

function validAcquisitionDetails(details: {
  fornecedor?: string;
  numero_pedido?: string;
  data_pedido?: string;
  data_recebimento?: string;
  numero_fatura?: string;
  data_fatura?: string;
  preco_aquisicao?: string;
}) {
  const validDate = (value?: string) => {
    if (!value) return true;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const parsed = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
  };
  const validMoney = !details.preco_aquisicao || (/^\d{1,10}(?:[.,]\d{1,2})?$/.test(details.preco_aquisicao) && Number(details.preco_aquisicao.replace(',', '.')) <= 9999999999.99);
  return (details.fornecedor?.trim().length ?? 0) <= 200
    && (details.numero_pedido?.trim().length ?? 0) <= 80
    && (details.numero_fatura?.trim().length ?? 0) <= 100
    && validDate(details.data_pedido) && validDate(details.data_recebimento) && validDate(details.data_fatura)
    && (!details.data_pedido || !details.data_recebimento || details.data_recebimento >= details.data_pedido)
    && validMoney;
}

export async function deleteExemplar(id: string) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  const supabase = await createClient();

  const { error } = await supabase
    .from('exemplares')
    .delete()
    .eq('id', id);

  if (error) {
    return { success: false };
  }

  invalidateAdminBibliotecaCache();
  invalidateUserAreaCache();
  return { success: true };
}

export async function getBibliotecaAssociacoes(search?: string) {
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
  const supabase = await createClient();
  const busca = search?.trim() || null;
  const [{ data, error }, { data: bloqueios, error: bloqueiosError }] = await Promise.all([
    supabase.rpc('biblioteca_listar_associacoes_v2', { p_busca: busca }),
    supabase.rpc('biblioteca_listar_bloqueios_circulacao', { p_busca: busca }),
  ]);
  if (error || bloqueiosError) return [];
  const bloqueioPorId = new Map((bloqueios || []).map((item: { id: string; circulacao_bloqueada: boolean }) => [item.id, item.circulacao_bloqueada]));
  return (data || []).map((item: { id: string }) => ({
    ...item,
    circulacao_bloqueada: bloqueioPorId.get(item.id) ?? false,
  }));
}

export async function resolveBibliotecaPessoaPorCarteirinha(rawCode: string) {
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
  const code = rawCode.trim().toUpperCase();
  if (!/^GEEF-BIB-[0-9]{8,}$/.test(code)) return { success: false as const, message: 'Informe um código de carteirinha válido.' };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('biblioteca_listar_associacoes_v2', { p_busca: code });
  if (error) throw new Error('Não foi possível consultar a carteirinha.');
  const association = ((data ?? []) as Array<{
    pessoa_id: string; nome: string; codigo_cartao: string; status: string; inicio_em: string; fim_em: string | null;
  }>).find((item) => item.codigo_cartao === code);
  if (!association) return { success: false as const, message: 'Carteirinha não encontrada.' };

  const vigency = getLibraryAssociationVigency(association);
  const { data: person, error: personError } = await supabase.from('pessoas').select('id').eq('id', association.pessoa_id).eq('status', 'ativo').maybeSingle();
  if (personError) throw new Error('Não foi possível validar a pessoa da carteirinha.');
  if (!person) return { success: false as const, message: 'A pessoa não está ativa no cadastro GEEF.' };
  return {
    success: true as const,
    person: { id: association.pessoa_id, nome: association.nome },
    vigency: libraryAssociationVigencyLabels[vigency],
  };
}

export async function getBibliotecaHistoricoAssociacao(id: string) {
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('biblioteca_listar_historico_associacao', {
    p_associacao_id: id,
  });
  return error ? [] : data || [];
}

export async function getBibliotecaTiposAssociacao(includeInactive = false) {
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('biblioteca_listar_tipos_associacao', {
    p_incluir_inativos: includeInactive,
  });
  return error ? [] : data || [];
}

export async function createBibliotecaTipoAssociacao(formData: FormData) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  const nome = String(formData.get('nome') || '').trim();
  const descricao = String(formData.get('descricao') || '').trim() || null;
  const rawDays = String(formData.get('vigencia_padrao_dias') || '').trim();
  const days = rawDays ? Number(rawDays) : null;
  if (nome.length < 2 || nome.length > 120 || (descricao?.length ?? 0) > 500 || (days !== null && (!Number.isInteger(days) || days < 1 || days > 3650))) return { success: false };
  const supabase = await createClient();
  const { error } = await supabase.rpc('biblioteca_criar_tipo_associacao_v2', {
    p_nome: nome,
    p_descricao: descricao,
    p_vigencia_padrao_dias: days,
  });
  if (error) {
    console.error('[biblioteca] RPC biblioteca_criar_tipo_associacao falhou:', error.code, error.message);
    return { success: false };
  }
  revalidatePath('/admin/biblioteca/associados');
  revalidatePath('/admin/biblioteca/associados/tipos');
  return { success: true };
}

export async function setBibliotecaTipoAssociacaoVigencia(id: string, formData: FormData) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  const rawDays = String(formData.get('vigencia_padrao_dias') || '').trim();
  const days = rawDays ? Number(rawDays) : null;
  if (days !== null && (!Number.isInteger(days) || days < 1 || days > 3650)) return { success: false };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('biblioteca_definir_vigencia_tipo_associacao', {
    p_id: id,
    p_vigencia_padrao_dias: days,
  });
  if (error || data !== true) return { success: false };
  revalidatePath('/admin/biblioteca/associados');
  revalidatePath('/admin/biblioteca/associados/tipos');
  return { success: true };
}

export async function setBibliotecaTipoAssociacaoActive(id: string, active: boolean) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('biblioteca_definir_tipo_associacao_ativo', {
    p_id: id,
    p_ativo: active,
  });
  if (error || data !== true) return { success: false };
  revalidatePath('/admin/biblioteca/associados');
  revalidatePath('/admin/biblioteca/associados/tipos');
  return { success: true };
}

export async function getBibliotecaPoliticasReservaAssociacao() {
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('biblioteca_listar_politicas_reserva_associacao');
  if (error) throw new Error('Não foi possível carregar as regras de reserva por tipo.');
  return data ?? [];
}

export async function setBibliotecaPoliticaReservaAssociacao(id: string, formData: FormData) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  const permite = formData.get('permite_reservas') === 'on';
  const limite = Number(formData.get('limite_reservas_ativas'));
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id) || !Number.isInteger(limite) || limite < 0 || limite > 100) return { success: false };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('biblioteca_definir_politica_reserva_associacao', {
    p_tipo_associacao_id: id,
    p_permite_reservas: permite,
    p_limite_reservas_ativas: limite,
  });
  if (error || data !== true) return { success: false };
  revalidatePath('/admin/biblioteca/associados/tipos');
  revalidatePath('/admin/biblioteca/reservas');
  revalidatePath('/biblioteca/leitor');
  return { success: true };
}

export async function getPessoasElegiveisBiblioteca(search?: string) {
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('biblioteca_buscar_pessoas_associacao', {
    p_busca: search?.trim() || null,
  });
  return error ? [] : data || [];
}

export async function createBibliotecaAssociacao(formData: FormData) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  const pessoaId = String(formData.get('pessoa_id') || '');
  const inicioEm = String(formData.get('inicio_em') || '') || null;
  const fimEm = String(formData.get('fim_em') || '') || null;
  const observacoes = String(formData.get('observacoes') || '').trim() || null;
  const tipoAssociacaoId = String(formData.get('tipo_associacao_id') || '') || null;
  if (!pessoaId) return { success: false };

  const supabase = await createClient();
  const { error } = await supabase.rpc('biblioteca_criar_associacao_v2', {
    p_pessoa_id: pessoaId,
    p_inicio_em: inicioEm,
    p_fim_em: fimEm,
    p_observacoes: observacoes,
    p_tipo_associacao_id: tipoAssociacaoId,
  });
  if (error) {
    console.error('[biblioteca] RPC biblioteca_criar_associacao_v2 falhou:', error.code, error.message);
    return { success: false };
  }
  invalidateAdminBibliotecaCache();
  revalidatePath('/admin/biblioteca/associados');
  return { success: true };
}

export async function updateBibliotecaAssociacaoTipo(id: string, formData: FormData) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  const tipoAssociacaoId = String(formData.get('tipo_associacao_id') || '') || null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('biblioteca_atualizar_tipo_associacao', {
    p_id: id,
    p_tipo_associacao_id: tipoAssociacaoId,
  });
  if (error || data !== true) return { success: false };
  invalidateAdminBibliotecaCache();
  revalidatePath('/admin/biblioteca/associados');
  invalidateUserAreaCache();
  return { success: true };
}

export async function renewBibliotecaAssociacao(id: string, formData: FormData) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  const inicioEm = String(formData.get('inicio_em') || '');
  const fimEm = String(formData.get('fim_em') || '') || null;
  const tipoAssociacaoId = String(formData.get('tipo_associacao_id') || '') || null;
  const observacoes = String(formData.get('observacoes') || '').trim() || null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(inicioEm) || (fimEm && !/^\d{4}-\d{2}-\d{2}$/.test(fimEm))) return { success: false };
  const supabase = await createClient();
  const { error } = await supabase.rpc('biblioteca_renovar_associacao', {
    p_id: id,
    p_inicio_em: inicioEm,
    p_fim_em: fimEm,
    p_tipo_associacao_id: tipoAssociacaoId,
    p_observacoes: observacoes,
  });
  if (error) return { success: false };
  invalidateAdminBibliotecaCache();
  revalidatePath('/admin/biblioteca/associados');
  invalidateUserAreaCache();
  return { success: true };
}

export async function updateBibliotecaAssociacaoStatus(id: string, formData: FormData) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  const status = String(formData.get('status') || '');
  const fimEm = String(formData.get('fim_em') || '') || null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('biblioteca_atualizar_associacao_status', {
    p_id: id,
    p_status: status,
    p_fim_em: fimEm,
  });
  if (error || data !== true) return { success: false };
  invalidateAdminBibliotecaCache();
  revalidatePath('/admin/biblioteca/associados');
  invalidateUserAreaCache();
  return { success: true };
}

export async function updateBibliotecaAssociacaoCirculacao(id: string, formData: FormData) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  const valor = String(formData.get('circulacao_bloqueada') || '');
  if (valor !== 'true' && valor !== 'false') return { success: false };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('biblioteca_definir_bloqueio_circulacao', {
    p_id: id,
    p_bloqueada: valor === 'true',
  });
  if (error || data !== true) return { success: false };
  invalidateAdminBibliotecaCache();
  revalidatePath('/admin/biblioteca/associados');
  invalidateUserAreaCache();
  return { success: true };
}
