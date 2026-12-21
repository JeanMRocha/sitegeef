'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { requireModuleAccess } from '@/lib/auth/permissions';
import { parseSerialReportFilters, type SerialReportFilters } from '@/lib/biblioteca/serial-report-filters';

const route = '/admin/biblioteca/seriados';

export async function getSeriados(filters: SerialReportFilters = {}) {
  await requireModuleAccess('pode_biblioteca');
  const reportFilters = parseSerialReportFilters(filters);
  const supabase = await createClient();
  const [{ data: subscriptions, error: subscriptionsError }, { data: issues, error: issuesError }, { data: works, error: worksError }, { data: events, error: eventsError }, { data: report, error: reportError }, { data: suppliers, error: suppliersError }] = await Promise.all([
    supabase.from('biblioteca_assinaturas_seriados').select('id, livro_id, fornecedor, inicio_em, fim_em, periodicidade, intervalo, proximo_fasciculo_em, ativo, catalogo_livros(titulo, isbn)').order('ativo', { ascending: false }).order('proximo_fasciculo_em'),
    supabase.from('biblioteca_fasciculos_seriados').select('id, assinatura_id, previsto_para, volume, numero, situacao, recebido_em, exemplar_id').order('previsto_para', { ascending: false }).limit(500),
    supabase.from('obras').select('livro_id, titulo').eq('ativo', true).order('titulo'),
    supabase.from('biblioteca_seriado_eventos').select('id, assinatura_id, fasciculo_id, acao, motivo, realizado_por, realizado_em').order('realizado_em', { ascending: false }).limit(100),
    supabase.rpc('biblioteca_seriado_relatorio'),
    supabase.rpc('biblioteca_seriado_desempenho_fornecedor', { p_data_inicio: reportFilters.start, p_data_fim: reportFilters.end }),
  ]);
  if (subscriptionsError) throw new Error(subscriptionsError.message);
  if (issuesError) throw new Error(issuesError.message);
  if (worksError) throw new Error(worksError.message);
  if (eventsError) throw new Error(eventsError.message);
  if (reportError) throw new Error(reportError.message);
  if (suppliersError) throw new Error(suppliersError.message);
  return { subscriptions: subscriptions ?? [], issues: issues ?? [], works: works ?? [], events: events ?? [], report: report ?? [], suppliers: suppliers ?? [] };
}

export async function createSerialSubscription(formData: FormData) {
  await requireModuleAccess('pode_biblioteca');
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('biblioteca_seriado_criar_assinatura', {
    p_livro_id: String(formData.get('livro_id') || ''),
    p_inicio_em: String(formData.get('inicio_em') || ''),
    p_periodicidade: String(formData.get('periodicidade') || ''),
    p_fornecedor: String(formData.get('fornecedor') || '') || null,
    p_intervalo: Number(formData.get('intervalo') || 1),
    p_fim_em: String(formData.get('fim_em') || '') || null,
    p_observacao: String(formData.get('observacao') || '') || null,
  });
  if (error) throw new Error(error.message);
  revalidatePath(route);
  return data;
}

export async function generateSerialIssues(subscriptionId: string) {
  await requireModuleAccess('pode_biblioteca');
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('biblioteca_seriado_gerar_previsoes', { p_assinatura_id: subscriptionId });
  if (error) throw new Error(error.message);
  revalidatePath(route);
  return data;
}

export async function receiveSerialIssue(issueId: string, formData: FormData) {
  await requireModuleAccess('pode_biblioteca');
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('biblioteca_seriado_receber_fasciculo', {
    p_fasciculo_id: issueId,
    p_codigo: String(formData.get('codigo') || ''),
    p_localizacao: String(formData.get('localizacao') || '') || null,
    p_volume: String(formData.get('volume') || '') || null,
    p_numero: String(formData.get('numero') || '') || null,
    p_observacao: String(formData.get('observacao') || '') || null,
  });
  if (error) throw new Error(error.message);
  revalidatePath(route);
  revalidatePath('/admin/biblioteca');
  return data;
}

export async function closeSerialSubscription(subscriptionId: string, formData: FormData) {
  await requireModuleAccess('pode_biblioteca');
  const supabase = await createClient();
  const { error } = await supabase.rpc('biblioteca_seriado_encerrar_assinatura', {
    p_assinatura_id: subscriptionId,
    p_motivo: String(formData.get('motivo') || ''),
  });
  if (error) throw new Error(error.message);
  revalidatePath(route);
}

export async function cancelSerialIssue(issueId: string, formData: FormData) {
  await requireModuleAccess('pode_biblioteca');
  const supabase = await createClient();
  const { error } = await supabase.rpc('biblioteca_seriado_cancelar_fasciculo', {
    p_fasciculo_id: issueId,
    p_motivo: String(formData.get('motivo') || ''),
  });
  if (error) throw new Error(error.message);
  revalidatePath(route);
}

export async function updateSerialSubscription(subscriptionId: string, formData: FormData) {
  await requireModuleAccess('pode_biblioteca');
  const supabase = await createClient();
  const { error } = await supabase.rpc('biblioteca_seriado_atualizar_assinatura', {
    p_assinatura_id: subscriptionId,
    p_fornecedor: String(formData.get('fornecedor') || '') || null,
    p_fim_em: String(formData.get('fim_em') || '') || null,
    p_periodicidade: String(formData.get('periodicidade') || ''),
    p_intervalo: Number(formData.get('intervalo') || 1),
    p_motivo: String(formData.get('motivo') || ''),
  });
  if (error) throw new Error(error.message);
  revalidatePath(route);
}
