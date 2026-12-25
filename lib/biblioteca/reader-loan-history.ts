import 'server-only';
import { calculateRange } from '@/lib/admin/query-helpers';
import { createServiceRoleClient } from '@/lib/supabase/service-role';

const PAGE_SIZE = 20;

export type ReaderLoanHistoryItem = {
  id: string;
  data_retirada: string;
  data_devolucao: string | null;
  exemplares?: {
    codigo?: string | null;
    obra?: { titulo?: string | null; autor?: string | null } | null;
  } | null;
};

export async function getReaderLoanHistory(pessoaId: string, requestedPage: number) {
  const supabase = createServiceRoleClient();
  const safePage = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;

  const countResult = await supabase
    .from('emprestimos')
    .select('id', { count: 'exact', head: true })
    .eq('pessoa_id', pessoaId)
    .eq('status', 'devolvido');
  if (countResult.error) throw new Error('Não foi possível carregar o histórico de empréstimos.');

  const total = countResult.count ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(safePage, totalPages);
  const range = calculateRange(page, PAGE_SIZE);
  const result = await supabase
    .from('emprestimos')
    .select('id, data_retirada, data_devolucao, exemplares(codigo, obra:obras(titulo, autor))')
    .eq('pessoa_id', pessoaId)
    .eq('status', 'devolvido')
    .order('data_devolucao', { ascending: false, nullsFirst: false })
    .order('id', { ascending: false })
    .range(range.start, range.end);
  if (result.error) throw new Error('Não foi possível carregar o histórico de empréstimos.');

  return {
    loans: (result.data ?? []) as ReaderLoanHistoryItem[],
    total,
    page,
    pageSize: PAGE_SIZE,
    totalPages,
  };
}
