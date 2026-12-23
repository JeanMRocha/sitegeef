import { beforeEach, describe, expect, it, vi } from 'vitest';

const { createServiceRoleClient } = vi.hoisted(() => ({ createServiceRoleClient: vi.fn() }));
vi.mock('@/lib/supabase/service-role', () => ({ createServiceRoleClient }));
vi.mock('next/cache', () => ({ unstable_cache: (callback: () => unknown) => callback }));

import { listPublicLibraryBooksPage } from '@/lib/biblioteca/public-biblioteca';

function queryBuilder(data: unknown[]) {
  const builder: any = {
    select: () => builder,
    eq: () => builder,
    order: () => builder,
    limit: () => builder,
    in: () => builder,
    then: (resolve: (value: unknown) => unknown) => Promise.resolve({ data, error: null }).then(resolve),
  };
  return builder;
}

function book(id: string, titulo: string) {
  return {
    id,
    livro_id: `catalog-${id}`,
    titulo,
    autor: null,
    editora: null,
    categoria: null,
    sinopse: null,
    capa_url: null,
    publico: null,
    livro: { isbn: null, idioma: null, serie: null, edicao: null, ano_publicacao: null, descricao_fisica: null, local_publicacao: null, classificacao: null, numero_chamada: null, atualizado_em: null },
    exemplares: [],
  };
}

describe('ordenação CQL do catálogo público', () => {
  beforeEach(() => createServiceRoleClient.mockReset());

  it('aplica sortBy title descendente mantendo a paginação global', async () => {
    const rpc = vi.fn()
      .mockResolvedValueOnce({ data: [{ obra_id: 'obra-primeira-pagina', total_count: 4 }], error: null })
      .mockResolvedValueOnce({ data: [
        { obra_id: 'obra-a', total_count: 4 },
        { obra_id: 'obra-b', total_count: 4 },
      ], error: null });
    createServiceRoleClient.mockReturnValue({
      rpc,
      from: (table: string) => queryBuilder(table === 'obras' ? [book('obra-a', 'A'), book('obra-b', 'B')] : []),
    });

    const result = await listPublicLibraryBooksPage(
      { cql: 'kardec sortBy title/sort.descending' },
      1,
      2,
    );

    expect(rpc.mock.calls.map(([, params]) => params.p_pagina)).toEqual([1, 2]);
    expect(rpc.mock.calls[1][1].p_ast).toEqual({ type: 'term', field: 'anywhere', value: 'kardec' });
    expect(result.books.map((item) => item.id)).toEqual(['obra-b', 'obra-a']);
  });

  it('envia a relação exact intacta para a RPC de catálogo', async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: [{ obra_id: 'obra-exata', total_count: 1 }], error: null,
    });
    createServiceRoleClient.mockReturnValue({
      rpc,
      from: (table: string) => queryBuilder(table === 'obras' ? [book('obra-exata', 'O Livro')] : []),
    });

    await listPublicLibraryBooksPage({ cql: 'title exact "O Livro"' }, 1, 24);

    expect(rpc).toHaveBeenCalledWith('library_public_catalog_cql_page', expect.objectContaining({
      p_ast: { type: 'term', field: 'title', value: 'O Livro', relation: 'exact' },
    }));
  });
});
