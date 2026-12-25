import { requireModuleAccess } from '@/lib/auth/permissions';
import { createServiceRoleClient } from '@/lib/supabase/service-role';
import { BibliotecaCsvLimitError, serializeBibliotecaCsvBounded } from '@/lib/biblioteca/csv';

const PAGE_SIZE = 1000;
const MAX_EXPORT_RECORDS = 100_000;
const MAX_EXPORT_OFFSET = 1_000_000;
const MAX_OUTPUT_BYTES = 25_000_000;

class ExportLimitError extends Error {}

async function fetchPageWindow(queryFactory: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>, offset: number, limit: number) {
  const rows: unknown[] = [];
  for (let fetched = 0; fetched < limit; fetched += PAGE_SIZE) {
    const pageSize = Math.min(PAGE_SIZE, limit - fetched);
    const { data, error } = await queryFactory(offset + fetched, offset + fetched + pageSize - 1);
    if (error) throw new Error(error.message);
    const batch = data ?? [];
    rows.push(...batch);
    if (!data || data.length < pageSize) break;
  }
  return rows;
}

function csvResponse(rows: unknown[][], filename: string) {
  let output: string;
  try {
    output = serializeBibliotecaCsvBounded(rows, { maxRows: MAX_EXPORT_RECORDS + 1, maxBytes: MAX_OUTPUT_BYTES });
  } catch (error) {
    if (!(error instanceof BibliotecaCsvLimitError)) throw error;
    throw new ExportLimitError('A exportação ultrapassou o limite de 25 MB; reduza a quantidade de registros por arquivo.');
  }
  return new Response(output, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export async function GET(request: Request) {
  try {
    await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
    const params = new URL(request.url).searchParams;
    const type = params.get('tipo') ?? 'bibliografia';
    if (type !== 'bibliografia' && type !== 'exemplares') {
      return Response.json({ error: 'Tipo de exportação inválido.' }, { status: 400 });
    }
    const offsetText = params.get('inicio') ?? '0';
    const limitText = params.get('limite') ?? '10000';
    if (!/^\d+$/.test(offsetText) || !/^\d+$/.test(limitText)) {
      return Response.json({ error: 'Informe início e quantidade como números inteiros.' }, { status: 400 });
    }
    const offset = Number(offsetText);
    const limit = Number(limitText);
    if (!Number.isSafeInteger(offset) || offset > MAX_EXPORT_OFFSET || !Number.isSafeInteger(limit) || limit < 1 || limit > MAX_EXPORT_RECORDS) {
      return Response.json({ error: 'O início deve estar entre 0 e 1.000.000 e a quantidade entre 1 e 100.000 registros.' }, { status: 400 });
    }
    const supabase = createServiceRoleClient();

    if (type === 'exemplares') {
      const exemplares = await fetchPageWindow((from, to) => supabase.from('exemplares')
        .select('codigo,conservacao,localizacao,origem,situacao,fornecedor,numero_pedido,data_pedido,data_recebimento,numero_fatura,data_fatura,preco_aquisicao,obra:obras!inner(id,titulo,autor,isbn,livro:catalogo_livros!inner(titulo,editora,categoria))')
        .order('codigo').range(from, to), offset, limit);
      const rows = exemplares.map((raw) => {
        const item = raw as any;
        const obra = Array.isArray(item.obra) ? item.obra[0] : item.obra;
        const book = Array.isArray(obra?.livro) ? obra.livro[0] : obra?.livro;
        return [item.codigo, obra?.id, book?.titulo ?? obra?.titulo, obra?.autor, obra?.isbn, item.situacao, item.conservacao, item.localizacao, item.origem, item.fornecedor, item.numero_pedido, item.data_pedido, item.data_recebimento, item.numero_fatura, item.data_fatura, item.preco_aquisicao];
      });
      return csvResponse([
        ['codigo_exemplar', 'obra_id', 'titulo', 'autor', 'isbn', 'situacao', 'conservacao', 'localizacao', 'origem', 'fornecedor', 'numero_pedido', 'data_pedido', 'data_recebimento', 'numero_fatura', 'data_fatura', 'preco_aquisicao'],
        ...rows,
      ], 'biblioteca-exemplares.csv');
    }

    const rawWorks = await fetchPageWindow((from, to) => supabase.from('obras')
      .select('id,capa_url,livro:catalogo_livros!inner(id,titulo,autor,editora,isbn,categoria,sinopse,publico,tipo_material,colecao,idioma,serie,edicao,ano_publicacao,descricao_fisica,local_publicacao,classificacao,numero_chamada)')
      .order('titulo').range(from, to), offset, limit);
    const uniqueWorks = new Map<string, unknown>();
    for (const raw of rawWorks) {
      const row = raw as any;
      const book = Array.isArray(row.livro) ? row.livro[0] : row.livro;
      if (typeof book?.id === 'string' && !uniqueWorks.has(book.id)) uniqueWorks.set(book.id, { ...row, livro: book });
    }
    const works = [...uniqueWorks.values()];
    const bookIds = works.map((raw) => (raw as any).livro.id as string);
    const authorData: unknown[] = [];
    const identifierData: unknown[] = [];
    const itemData: unknown[] = [];
    const customFieldData: unknown[] = [];
    for (let start = 0; start < bookIds.length; start += 200) {
      const batch = bookIds.slice(start, start + 200);
      const [authorRows, identifierRows, itemRows, customRows] = await Promise.all([
        supabase.from('catalogo_livro_autores').select('livro_id,ordem,papel,autor:catalogo_autores(nome)').in('livro_id', batch),
        supabase.from('catalogo_identificadores').select('livro_id,tipo,valor').in('livro_id', batch),
        supabase.from('obras').select('livro_id,exemplares(codigo)').in('livro_id', batch),
        supabase.from('catalogo_livro_campos_personalizados').select('livro_id,valor,campo:catalogo_campos_personalizados(nome,ativo)').in('livro_id', batch),
      ]);
      if (authorRows.error || identifierRows.error || itemRows.error || customRows.error) throw new Error('Falha ao carregar autoridades, campos ou exemplares do catálogo.');
      authorData.push(...(authorRows.data ?? []));
      identifierData.push(...(identifierRows.data ?? []));
      itemData.push(...(itemRows.data ?? []));
      customFieldData.push(...(customRows.data ?? []));
    }
    const byBook = <T extends { livro_id: string }>(rows: T[]) => rows.reduce((map, row) => {
      const bucket = map.get(row.livro_id) ?? [];
      bucket.push(row);
      map.set(row.livro_id, bucket);
      return map;
    }, new Map<string, T[]>());
    const authors = byBook(authorData as Array<{ livro_id: string; ordem: number; papel: string; autor?: { nome?: string } | { nome?: string }[] | null }>);
    const identifiers = byBook(identifierData as Array<{ livro_id: string; tipo: string; valor: string }>);
    const itemCodes = byBook(itemData.flatMap((row: any) => (row.exemplares ?? []).map((item: { codigo: string }) => ({ livro_id: row.livro_id, codigo: item.codigo }))));
    const customFields = byBook(customFieldData as Array<{ livro_id: string; valor: string; campo?: { nome?: string; ativo?: boolean } | { nome?: string; ativo?: boolean }[] | null }>);
    const rows = works.map((raw) => {
      const row = raw as any;
      const book = row.livro;
      const authorNames = (authors.get(book.id) ?? []).sort((a, b) => a.ordem - b.ordem).map((entry) => {
        const author = Array.isArray(entry.autor) ? entry.autor[0] : entry.autor;
        return `${entry.papel}: ${author?.nome ?? ''}`;
      });
      const alternateIds = (identifiers.get(book.id) ?? []).map((entry) => `${entry.tipo}:${entry.valor}`);
      const codes = [...new Set((itemCodes.get(book.id) ?? []).map((entry) => entry.codigo))];
      const customValues = Object.fromEntries((customFields.get(book.id) ?? []).flatMap((entry) => {
        const field = Array.isArray(entry.campo) ? entry.campo[0] : entry.campo;
        return field?.ativo && field.nome ? [[field.nome, entry.valor]] : [];
      }));
      return [book.id, book.titulo, authorNames.join(' | ') || book.autor, book.editora, book.isbn, book.categoria, book.sinopse, row.capa_url, book.publico, book.tipo_material, book.colecao, book.idioma, book.serie, alternateIds.join(' | '), codes.join(' | '), JSON.stringify(customValues), book.edicao, book.ano_publicacao, book.descricao_fisica, book.local_publicacao, book.classificacao, book.numero_chamada];
    });
    return csvResponse([
      ['livro_id', 'titulo', 'autores', 'editora', 'isbn', 'assunto', 'sinopse', 'capa_url', 'publico', 'tipo_material', 'colecao', 'idioma', 'serie', 'identificadores_alternativos', 'codigos_exemplares', 'campos_personalizados', 'edicao', 'ano_publicacao', 'descricao_fisica', 'local_publicacao', 'classificacao', 'numero_chamada'],
      ...rows,
    ], 'biblioteca-bibliografia.csv');
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Access denied')) {
      return Response.json({ error: 'Acesso negado à exportação do catálogo da Biblioteca.' }, { status: 403 });
    }
    if (error instanceof ExportLimitError) {
      return Response.json({ error: error.message }, { status: 413 });
    }
    console.error('[biblioteca/catalogo] Falha na exportação:', error);
    return Response.json({ error: 'Não foi possível exportar o catálogo da Biblioteca.' }, { status: 500 });
  }
}
