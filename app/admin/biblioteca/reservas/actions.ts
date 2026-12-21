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
    .eq('status', 'aguardando')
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
  await requireModuleAccess('pode_biblioteca', ['bibliotecario']);
  return getReservasCached(page);
}

export async function getReservaById(id: string) {
  await requireModuleAccess('pode_biblioteca', ['bibliotecario']);
  const supabase = createServiceRoleClient();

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

  invalidateUserAreaCache();
  return data;
}

export async function createReserva(formData: {
  pessoa_id: string;
  obra_id: string;
}) {
  await requireModuleAccess('pode_biblioteca', ['bibliotecario']);
  const supabase = createServiceRoleClient();

  // Get next position in queue
  const { data: lastReserva } = await supabase
    .from('reservas')
    .select('posicao_fila')
    .eq('obra_id', formData.obra_id)
    .eq('status', 'aguardando')
    .order('posicao_fila', { ascending: false })
    .limit(1)
    .single();

  const proximaPosicao = (lastReserva?.posicao_fila || 0) + 1;

  const { data, error } = await supabase
    .from('reservas')
    .insert([
      {
        pessoa_id: formData.pessoa_id,
        obra_id: formData.obra_id,
        posicao_fila: proximaPosicao,
        status: 'aguardando',
      },
    ])
    .select()
    .single();

  if (error) return null;

  invalidateAdminBibliotecaCache();
  invalidateUserAreaCache();
  return data;
}

export async function cancelarReserva(id: string) {
  await requireModuleAccess('pode_biblioteca', ['bibliotecario']);
  const supabase = createServiceRoleClient();

  // Get the reservation details
  const { data: reserva, error: getError } = await supabase
    .from('reservas')
    .select('obra_id, posicao_fila')
    .eq('id', id)
    .single();

  if (getError) throw getError;

  // Update reservation status
  const { error: updateError } = await supabase
    .from('reservas')
    .update({ status: 'cancelado' })
    .eq('id', id);

  if (updateError) throw updateError;

  // Reorder remaining reservations for this obra
  const { data: reservasRestantes } = await supabase
    .from('reservas')
    .select('id, posicao_fila')
    .eq('obra_id', reserva.obra_id)
    .eq('status', 'aguardando')
    .order('posicao_fila', { ascending: true });

  if (reservasRestantes) {
    for (let i = 0; i < reservasRestantes.length; i++) {
      await supabase
        .from('reservas')
        .update({ posicao_fila: i + 1 })
        .eq('id', reservasRestantes[i].id);
    }
  }

  invalidateAdminBibliotecaCache();
  invalidateUserAreaCache();
  return { success: true };
}

export async function confirmarReserva(id: string, exemplar_id: string) {
  await requireModuleAccess('pode_biblioteca', ['bibliotecario']);
  const supabase = createServiceRoleClient();

  // Update reservation status
  const { error: updateError } = await supabase
    .from('reservas')
    .update({ status: 'confirmado' })
    .eq('id', id);

  if (updateError) throw updateError;

  // Update exemplar status to reservado
  const { error: exemplarError } = await supabase
    .from('exemplares')
    .update({ situacao: 'reservado' })
    .eq('id', exemplar_id);

  if (exemplarError) throw exemplarError;

  invalidateAdminBibliotecaCache();
  invalidateUserAreaCache();
  return { success: true };
}

export async function getPessoasDisponiveis() {
  await requireModuleAccess('pode_biblioteca', ['bibliotecario']);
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
  await requireModuleAccess('pode_biblioteca', ['bibliotecario']);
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
  await requireModuleAccess('pode_biblioteca', ['bibliotecario']);
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('exemplares')
    .select('id, codigo, situacao')
    .eq('obra_id', obra_id)
    .in('situacao', ['disponivel', 'reservado']);

  if (error) return [];

  return data || [];
}
