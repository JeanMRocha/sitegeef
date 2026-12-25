import { getBibliotecaCirculacaoLista } from '@/app/admin/biblioteca/actions';
import { BibliotecaCsvLimitError, serializeBibliotecaCsvBounded } from '@/lib/biblioteca/csv';

export async function GET(request: Request) {
  const search = new URL(request.url).searchParams;
  const status = search.get('status') === 'abertos' ? 'abertos' : 'atrasados';
  const filters = {
    status,
    busca: search.get('busca') ?? '',
    from: search.get('from') || undefined,
    to: search.get('to') || undefined,
  } as const;

  try {
    const firstPage = await getBibliotecaCirculacaoLista({ ...filters, page: 1, pageSize: 1000 });
    if (firstPage.total > 100_000) return Response.json({ error: 'Refine os filtros para exportar até 100 mil linhas.' }, { status: 413 });
    const loans = [...firstPage.loans];
    const pages = Math.ceil(firstPage.total / firstPage.pageSize);
    for (let page = 2; page <= pages; page += 1) {
      const next = await getBibliotecaCirculacaoLista({ ...filters, page, pageSize: 1000 });
      loans.push(...next.loans);
    }

    const rows = [
      ['pessoa', 'obra', 'codigo_exemplar', 'data_retirada', 'prazo_devolucao', 'status'],
      ...loans.map((loan: any) => [
        loan.pessoas?.nome ?? '',
        loan.exemplares?.obra?.titulo ?? '',
        loan.exemplares?.codigo ?? '',
        loan.data_retirada,
        loan.prazo_devolucao,
        status === 'atrasados' ? 'atrasado' : 'em_aberto',
      ]),
    ];
    return new Response(serializeBibliotecaCsvBounded(rows), {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="biblioteca-emprestimos-${status}.csv"`,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    if (error instanceof BibliotecaCsvLimitError) return Response.json({ error: error.message }, { status: 413 });
    if (error instanceof Error && error.message.startsWith('Access denied')) {
      return Response.json({ error: 'Acesso negado ao relatório da Biblioteca.' }, { status: 403 });
    }
    if (error instanceof Error && /período|UUID|data|invertido/i.test(error.message)) {
      return Response.json({ error: error.message }, { status: 400 });
    }
    console.error('[biblioteca/circulacao] Falha na exportação CSV:', error);
    return Response.json({ error: 'Não foi possível exportar a circulação.' }, { status: 500 });
  }
}
