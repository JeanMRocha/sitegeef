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

  it('envia sortBy title descendente ao PostgreSQL antes da paginação', async () => {
    const rpc = vi.fn().mockResolvedValueOnce({ data: [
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

    expect(rpc.mock.calls.map(([, params]) => params.p_pagina)).toEqual([1]);
    expect(rpc.mock.calls[0][1].p_ast).toEqual({ type: 'term', field: 'anywhere', value: 'kardec' });
    expect(rpc.mock.calls[0][1].p_sort).toEqual([{ field: 'title', direction: 'desc' }]);
    expect(result.books.map((item) => item.id)).toEqual(['obra-a', 'obra-b']);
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

  it('mapeia == para comparação integral exata na RPC', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: [], error: null });
    createServiceRoleClient.mockReturnValue({ rpc, from: () => queryBuilder([]) });

    await listPublicLibraryBooksPage({ cql: 'title == "O Livro"' }, 1, 24);

    expect(rpc).toHaveBeenCalledWith('library_public_catalog_cql_page', expect.objectContaining({
      p_ast: { type: 'term', field: 'title', value: 'O Livro', relation: 'exact' },
    }));
  });

  it('mapeia =/string para comparação integral exata na RPC', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: [], error: null });
    createServiceRoleClient.mockReturnValue({ rpc, from: () => queryBuilder([]) });

    await listPublicLibraryBooksPage({ cql: 'title =/string "O Livro"' }, 1, 24);

    expect(rpc).toHaveBeenCalledWith('library_public_catalog_cql_page', expect.objectContaining({
      p_ast: { type: 'term', field: 'title', value: 'O Livro', relation: 'exact' },
    }));
  });

  it('envia todas as chaves sortBy em ordem para a RPC de catálogo', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: [], error: null });
    createServiceRoleClient.mockReturnValue({ rpc, from: () => queryBuilder([]) });

    await listPublicLibraryBooksPage(
      { cql: 'kardec sortBy author/sort.descending,publisher/sort.ascending' },
      1,
      24,
    );

    expect(rpc).toHaveBeenCalledWith('library_public_catalog_cql_page', expect.objectContaining({
      p_sort: [
        { field: 'author', direction: 'desc' },
        { field: 'publisher', direction: 'asc' },
      ],
    }));
  });

  it('envia aliases de idioma e série com suas direções para a RPC', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: [], error: null });
    createServiceRoleClient.mockReturnValue({ rpc, from: () => queryBuilder([]) });

    await listPublicLibraryBooksPage(
      { cql: 'kardec sortBy dc.language/sort.descending,series/sort.ascending' },
      1,
      24,
    );

    expect(rpc).toHaveBeenCalledWith('library_public_catalog_cql_page', expect.objectContaining({
      p_sort: [
        { field: 'language', direction: 'desc' },
        { field: 'series', direction: 'asc' },
      ],
    }));
  });

  it('normaliza context sets declarados antes de chamar a RPC', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: [], error: null });
    createServiceRoleClient.mockReturnValue({ rpc, from: () => queryBuilder([]) });

    await listPublicLibraryBooksPage(
      { cql: '>bib="info:srw/cql-context-set/1/dc-v1.1" bib.title = Kardec sortBy bib.title/sort.descending' },
      1,
      24,
    );

    expect(rpc).toHaveBeenCalledWith('library_public_catalog_cql_page', expect.objectContaining({
      p_ast: { type: 'term', field: 'title', value: 'Kardec' },
      p_sort: [{ field: 'title', direction: 'desc' }],
    }));
  });

  it('envia o nó prox com a distância e a direção validadas', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: [], error: null });
    createServiceRoleClient.mockReturnValue({ rpc, from: () => queryBuilder([]) });

    await listPublicLibraryBooksPage(
      { cql: 'title = QA prox/unit=word/distance<=2/ordered title = CQL' },
      1,
      24,
    );

    expect(rpc).toHaveBeenCalledWith('library_public_catalog_cql_page', expect.objectContaining({
      p_ast: {
        type: 'prox',
        left: { type: 'term', field: 'title', value: 'QA' },
        right: { type: 'term', field: 'title', value: 'CQL' },
        distance: { comparison: '<=', value: 2 },
        ordered: true,
      },
    }));
  });

  it('envia all/windowSize com seus termos e janela validados', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: [], error: null });
    createServiceRoleClient.mockReturnValue({ rpc, from: () => queryBuilder([]) });

    await listPublicLibraryBooksPage({ cql: 'title all/windowSize=5 "QA Obra"' }, 1, 24);

    expect(rpc).toHaveBeenCalledWith('library_public_catalog_cql_page', expect.objectContaining({
      p_ast: { type: 'allWindow', field: 'title', values: ['QA', 'Obra'], windowSize: 5 },
    }));
  });

  it('envia adj com os termos na ordem da frase', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: [], error: null });
    createServiceRoleClient.mockReturnValue({ rpc, from: () => queryBuilder([]) });

    await listPublicLibraryBooksPage({ cql: 'title adj "QA CQL"' }, 1, 24);

    expect(rpc).toHaveBeenCalledWith('library_public_catalog_cql_page', expect.objectContaining({
      p_ast: { type: 'adjacent', field: 'title', values: ['QA', 'CQL'] },
    }));
  });
});
