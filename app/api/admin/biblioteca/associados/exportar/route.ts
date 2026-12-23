import { getBibliotecaAssociationExportBatch } from '@/app/admin/biblioteca/associados/export-actions';
import { BibliotecaCsvLimitError, serializeBibliotecaCsvBounded } from '@/lib/biblioteca/csv';

export async function GET(request: Request) {
  const search = new URL(request.url).searchParams.get('search')?.trim() ?? '';
  if (search.length > 120) return Response.json({ error: 'A busca aceita até 120 caracteres.' }, { status: 400 });

  try {
    const rows: Awaited<ReturnType<typeof getBibliotecaAssociationExportBatch>> = [];
    for (let offset = 0; offset <= 100_000; offset += 1000) {
      const batch = await getBibliotecaAssociationExportBatch(search, offset);
      if (rows.length + batch.length > 100_000) {
        return Response.json({ error: 'Refine a busca para exportar até 100 mil associações.' }, { status: 413 });
      }
      rows.push(...batch);
      if (batch.length < 1000) break;
    }

    const csv = serializeBibliotecaCsvBounded([
      ['pessoa', 'codigo_carteirinha', 'tipo_associacao', 'status', 'circulacao_bloqueada', 'inicio_em', 'fim_em'],
      ...rows.map((row) => [
        row.nome,
        row.codigo_cartao,
        row.tipo_associacao ?? '',
        row.status,
        row.circulacao_bloqueada ? 'bloqueada' : 'liberada',
        row.inicio_em,
        row.fim_em ?? '',
      ]),
    ]);
    return new Response(csv, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="biblioteca-associados.csv"',
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    if (error instanceof BibliotecaCsvLimitError) return Response.json({ error: error.message }, { status: 413 });
    if (error instanceof Error && (error.message.startsWith('Access denied') || /permissão/i.test(error.message))) {
      return Response.json({ error: 'Acesso negado à exportação de associados da Biblioteca.' }, { status: 403 });
    }
    if (error instanceof Error && /busca|página de exportação/i.test(error.message)) {
      return Response.json({ error: error.message }, { status: 400 });
    }
    console.error('[biblioteca/associados] Falha na exportação CSV:', error);
    return Response.json({ error: 'Não foi possível exportar os associados.' }, { status: 500 });
  }
}
