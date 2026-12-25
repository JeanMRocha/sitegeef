'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { invalidateAdminBibliotecaCache } from '@/lib/admin/cache';
import { invalidateUserAreaCache } from '@/lib/areas/invalidate-user-area';
import { createClient } from '@/lib/supabase/server';

export async function renewReaderLoan(emprestimoId: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login?next=%2Fleitor');

  const { error } = await supabase.rpc('library_reader_renew_loan', {
    p_emprestimo_id: emprestimoId,
  });
  if (error) redirect('/leitor?emprestimo=renovacao-negada');

  invalidateAdminBibliotecaCache();
  invalidateUserAreaCache();
  revalidatePath('/leitor');
  revalidatePath('/biblioteca/leitor');
  redirect('/leitor?emprestimo=renovado');
}

export async function createReaderReservation(obraId: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login?next=%2Fbiblioteca%2Flivros');
  const { error } = await supabase.rpc('library_reader_create_reservation', { p_obra_id: obraId });
  if (error) redirect('/biblioteca/livros?erro=reserva');
  invalidateAdminBibliotecaCache();
  invalidateUserAreaCache();
  revalidatePath('/biblioteca/leitor');
  redirect('/biblioteca/leitor?reserva=criada');
}

export async function cancelReaderReservation(reservaId: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login?next=%2Fbiblioteca%2Fleitor');
  const { error } = await supabase.rpc('library_reader_cancel_reservation', { p_reserva_id: reservaId });
  if (error) redirect('/biblioteca/leitor?erro=cancelar-reserva');
  invalidateAdminBibliotecaCache();
  invalidateUserAreaCache();
  revalidatePath('/biblioteca/leitor');
  redirect('/biblioteca/leitor?reserva=cancelada');
}
