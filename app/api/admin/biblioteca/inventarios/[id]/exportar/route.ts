import { getInventarioParaExportacao } from '@/app/admin/biblioteca/inventarios/actions';
import { BibliotecaCsvLimitError, serializeBibliotecaCsvBounded } from '@/lib/biblioteca/csv';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const exportData = await getInventarioParaExportacao(id);
    if (!exportData) return Response.json({ error: 'Inventário não encontrado.' }, { status: 404 });
    const rows: unknown[][] = [
      ['inventario', exportData.inventario.titulo],
      ['iniciado_em', exportData.inventario.iniciado_em],
      ['estado', exportData.inventario.estado],
      ['localizacao_id', exportData.inventario.localizacao_id],
      ['assunto_id', exportData.inventario.assunto_id],
      [],
      ['codigo', 'obra', 'resultado', 'situacao_atual', 'localizado_em', 'observacao'],
      ...exportData.itens.map((item) => [
        item.codigo,
        item.exemplares?.obra?.titulo ?? (item.resultado === 'extra' ? 'Código extra' : ''),
        item.resultado,
        item.exemplares?.situacao ?? '',
        item.localizado_em,
        item.observacao,
      ]),
    ];
    return new Response(serializeBibliotecaCsvBounded(rows), {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="inventario-biblioteca-${id}.csv"`,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    if (error instanceof BibliotecaCsvLimitError) return Response.json({ error: error.message }, { status: 413 });
    if (error instanceof Error && (error.message.startsWith('Access denied') || error.message.startsWith('Acesso negado'))) {
      return Response.json({ error: 'Acesso negado ao inventário da Biblioteca.' }, { status: 403 });
    }
    if (error instanceof Error && error.message === 'Inventário inválido.') {
      return Response.json({ error: error.message }, { status: 400 });
    }
    console.error('[biblioteca/inventarios] Falha na exportação CSV:', error);
    return Response.json({ error: 'Não foi possível exportar o inventário.' }, { status: 500 });
  }
}
