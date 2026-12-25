'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { requireModuleAccess } from '@/lib/auth/permissions';
import { redirect } from 'next/navigation';
import { buildFlashNoticeUrl } from '@/lib/notificacoes/flash-notice';

const datePattern = /^\d{4}-\d{2}-\d{2}$/;

function validDate(value: string) {
  if (!datePattern.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export type BibliotecaVisitsSummaryRow = {
  data_visita: string;
  associados: number;
  visitantes: number;
  total: number;
};

export async function getBibliotecaResumoVisitas(from: string, to: string) {
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
  if (!validDate(from) || !validDate(to)) throw new Error('Informe datas válidas para o relatório de visitas.');
  const fromTime = new Date(`${from}T00:00:00.000Z`).getTime();
  const toTime = new Date(`${to}T00:00:00.000Z`).getTime();
  if (fromTime > toTime || toTime - fromTime > 365 * 86_400_000) {
    throw new Error('O período de visitas deve ter até 366 dias e terminar depois da data inicial.');
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('biblioteca_resumo_visitas', { p_de: from, p_ate: to });
  if (error) throw new Error('Não foi possível carregar o resumo de visitas da Biblioteca.');
  return (data ?? []) as BibliotecaVisitsSummaryRow[];
}

export async function registrarVisitaBiblioteca(formData: FormData) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  const data = String(formData.get('data_visita') ?? '').trim();
  const tipo = String(formData.get('tipo') ?? '').trim();
  const rawQuantity = String(formData.get('quantidade') ?? '').trim();
  const idempotencyKey = String(formData.get('chave_idempotencia') ?? '').trim();
  const quantity = Number(rawQuantity);
  const reason = String(formData.get('motivo_ajuste') ?? '').trim();
  if (!validDate(data) || !['associado', 'visitante'].includes(tipo)
    || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(idempotencyKey)
    || !/^-?\d+$/.test(rawQuantity) || !Number.isInteger(quantity)
    || quantity === 0 || quantity < -500 || quantity > 500
    || (quantity < 0 && (reason.length < 8 || reason.length > 200))) {
    return { success: false, message: 'Confira a data, o tipo, a quantidade e a justificativa do ajuste.' };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc('biblioteca_registrar_visitas', {
    p_data: data,
    p_tipo: tipo,
    p_quantidade: quantity,
    p_motivo_ajuste: quantity < 0 ? reason : null,
    p_chave_idempotencia: idempotencyKey,
  });
  if (error) {
    const message = error.message.includes('excede a quantidade')
      ? 'O ajuste não pode deixar a contagem do dia abaixo de zero.'
      : error.message.includes('excedeu 60 lançamentos')
        ? 'Limite de lançamentos atingido. Tente novamente após uma hora.'
      : error.message.includes('últimos 365 dias') || error.message.includes('entre hoje')
        ? 'A data deve estar entre hoje e os últimos 365 dias.'
        : 'Não foi possível registrar essa movimentação de visitas.';
    return { success: false, message };
  }

  revalidatePath('/admin/biblioteca/visitas');
  return { success: true, message: quantity < 0 ? 'Correção registrada no histórico.' : 'Visitas registradas.' };
}

export async function submitBibliotecaVisita(formData: FormData) {
  const result = await registrarVisitaBiblioteca(formData);
  const periodUrl = `/admin/biblioteca/visitas?de=${encodeURIComponent(String(formData.get('de') ?? ''))}&ate=${encodeURIComponent(String(formData.get('ate') ?? ''))}`;
  redirect(buildFlashNoticeUrl(periodUrl, {
    variant: result.success ? 'success' : 'error',
    message: result.message,
  }));
}
