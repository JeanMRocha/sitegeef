'use server';

import { unstable_cache } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { createServiceRoleClient } from '@/lib/supabase/service-role';
import { invalidateAdminBibliotecaCache } from '@/lib/admin/cache';
import { invalidateUserAreaCache } from '@/lib/areas/invalidate-user-area';
import { calculateRange } from '@/lib/admin/query-helpers';
import { requireModuleAccess } from '@/lib/auth/permissions';

async function loadReservas(page = 1) {
  const supabase = createServiceRoleClient();
  const pageSize = 20;
  const { start, end } = calculateRange(page, pageSize);

  const { data, count, error } = await supabase
    .from('reservas')
    .select(
      `
      *,
      pessoas (nome, email),
      obras (titulo, autor)
    `,
      { count: 'exact' }
    )
    .in('status', ['aguardando', 'confirmado'])
    .order('posicao_fila', { ascending: true })
    .range(start, end);

  if (error) return {
    reservas: [],
    total: 0,
    page,
    pageSize,
  };

  return {
    reservas: data || [],
    total: count || 0,
    page,
    pageSize,
  };
}

const getReservasCached = unstable_cache(loadReservas, ['admin-biblioteca-reservas'], {
  revalidate: 60,
  tags: ['admin-biblioteca'],
});

export async function getReservas(page = 1) {
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
  return getReservasCached(page);
}

export async function getReservaById(id: string) {
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('reservas')
    .select(
      `
      *,
      pessoas (id, nome, email),
      obras (id, titulo, autor),
      exemplares:exemplares(id, codigo, situacao)
    `
    )
    .eq('id', id)
    .single();

  if (error) return null;

  return data;
}

export async function createReserva(formData: {
  pessoa_id: string;
  obra_id: string;
}) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('library_create_reservation', {
    p_pessoa_id: formData.pessoa_id,
    p_obra_id: formData.obra_id,
  });

  if (error) return null;

  invalidateAdminBibliotecaCache();
  invalidateUserAreaCache();
  return data;
}

export async function cancelarReserva(id: string) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  const supabase = await createClient();
  const { error } = await supabase.rpc('library_cancel_reservation', { p_reserva_id: id });
  if (error) return { success: false };

  invalidateAdminBibliotecaCache();
  invalidateUserAreaCache();
  return { success: true };
}

export async function confirmarReserva(id: string, exemplar_id: string | null = null) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  const supabase = await createClient();
  const { error } = await supabase.rpc('library_confirm_reservation', {
    p_reserva_id: id,
    p_exemplar_id: exemplar_id,
  });
  if (error) return { success: false };

  invalidateAdminBibliotecaCache();
  invalidateUserAreaCache();
  return { success: true };
}

export async function getPessoasDisponiveis() {
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('pessoas')
    .select('id, nome, email')
    .eq('status', 'ativo')
    .order('nome');

  if (error) return [];

  return data || [];
}

export async function getObrasDisponiveis() {
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('obras')
    .select('id, titulo, autor')
    .eq('ativo', true)
    .order('titulo');

  if (error) return [];

  return data || [];
}

export async function getExemplaresdisponiveisParaReserva(obra_id: string) {
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
  const supabase = await createClient();
  const { data: statuses, error: statusError } = await (supabase as any).from('biblioteca_situacoes_exemplares')
    .select('codigo,impede_emprestimo,controlado_circulacao').eq('ativo', true);
  if (statusError || !statuses?.length) return [];
  const selectableStatuses = statuses.filter((status: { codigo: string; impede_emprestimo: boolean; controlado_circulacao: boolean }) =>
    status.codigo === 'reservado' || (!status.impede_emprestimo && !status.controlado_circulacao));
  if (!selectableStatuses.length) return [];

  const { data, error } = await supabase
    .from('exemplares')
    .select('id, codigo, situacao, situacao_config:biblioteca_situacoes_exemplares(nome,impede_emprestimo,controlado_circulacao)')
    .eq('obra_id', obra_id)
    .in('situacao', selectableStatuses.map((status: { codigo: string }) => status.codigo));

  if (error) return [];

  return data || [];
}
