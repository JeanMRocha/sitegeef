import { describe, expect, it, vi } from 'vitest';

const { createServiceRoleClient } = vi.hoisted(() => ({ createServiceRoleClient: vi.fn() }));
vi.mock('@/lib/supabase/service-role', () => ({ createServiceRoleClient }));
vi.mock('next/cache', () => ({ unstable_cache: (callback: () => unknown) => callback }));

import { countAvailableLibraryCopies, listPublicLibraryBooksForOaiPmh, type PublicLibraryBook } from '@/lib/biblioteca/public-biblioteca';

describe('contagem pública de exemplares disponíveis', () => {
  it('usa as regras do status e preserva o fallback dos registros antigos', () => {
    const book = {
      exemplares: [
        { id: 'copy-available', situacao: 'em_sala', situacao_config: { ativo: true, impede_emprestimo: false, controlado_circulacao: false } },
        { id: 'copy-no-loan', situacao: 'digital', situacao_config: { ativo: true, impede_emprestimo: true, controlado_circulacao: false } },
        { id: 'copy-borrowed', situacao: 'emprestado', situacao_config: { ativo: true, impede_emprestimo: true, controlado_circulacao: true } },
        { id: 'copy-legacy', situacao: 'disponivel' },
      ],
    } as unknown as PublicLibraryBook;
    expect(countAvailableLibraryCopies(book)).toBe(2);
  });

  it('percorre todas as páginas do catálogo do OAI-PMH acima de 1.000 obras', async () => {
    const selectedRelations: string[] = [];
    const filters: Array<[string, unknown]> = [];
    const rows = Array.from({ length: 1001 }, (_, index) => ({
      id: `work-${String(index).padStart(4, '0')}`,
      livro_id: `catalog-${String(index).padStart(4, '0')}`,
      titulo: `Obra ${String(index).padStart(4, '0')}`,
      autor: 'Autor QA', editora: null, categoria: null, sinopse: null, capa_url: null, publico: null,
      livro: { isbn: null, idioma: null, serie: null, edicao: null, ano_publicacao: null, descricao_fisica: null, local_publicacao: null, classificacao: null, numero_chamada: null, atualizado_em: '2026-12-22T00:00:00Z' },
      exemplares: [],
    }));
    const client = {
      from: (table: string) => {
        let cursor: string | null = null;
        const query: any = {
          select: (selection: string) => { selectedRelations.push(selection); return query; },
          eq: (field: string, value: unknown) => { filters.push([field, value]); return query; },
          order: () => query,
          limit: () => query,
          gt: (_field: string, value: string) => { cursor = value; return query; },
          in: () => query,
          then: (resolve: (result: { data: unknown[]; error: null }) => unknown) => {
            const page = table === 'obras'
              ? rows.filter((row) => !cursor || row.id > cursor).slice(0, 1000)
              : [];
            return Promise.resolve({ data: page, error: null }).then(resolve);
          },
        };
        return query;
      },
    };
    createServiceRoleClient.mockReturnValue(client);

    const books = await listPublicLibraryBooksForOaiPmh();

    expect(books).toHaveLength(1001);
    expect(books.at(-1)?.titulo).toBe('Obra 1000');
    expect(books.at(-1)?.livro[0]?.atualizado_em).toBe('2026-12-22T00:00:00Z');
    expect(selectedRelations[0]).toContain('catalogo_livros!inner');
    expect(filters).toContainEqual(['livro.ativo', true]);
  });

  it('interrompe a carga do OAI-PMH após 10.000 obras', async () => {
    const rows = Array.from({ length: 10_001 }, (_, index) => ({
      id: `work-${String(index).padStart(5, '0')}`,
      livro_id: `catalog-${String(index).padStart(5, '0')}`,
      titulo: `Obra ${index}`,
      autor: null, editora: null, categoria: null, sinopse: null, capa_url: null, publico: null,
      livro: { isbn: null, idioma: null, serie: null, edicao: null, ano_publicacao: null, descricao_fisica: null, local_publicacao: null, classificacao: null, numero_chamada: null, atualizado_em: null },
      exemplares: [],
    }));
    let cursor: string | null = null;
    let requestedLimit = 0;
    const client = {
      from: () => {
        const query: any = {
          select: () => query,
          eq: () => query,
          order: () => query,
          limit: (value: number) => { requestedLimit = value; return query; },
          gt: (_field: string, value: string) => { cursor = value; return query; },
          in: () => query,
          then: (resolve: (result: { data: unknown[]; error: null }) => unknown) => Promise.resolve({
            data: rows.filter((row) => !cursor || row.id > cursor).slice(0, requestedLimit), error: null,
          }).then(resolve),
        };
        return query;
      },
    };
    createServiceRoleClient.mockReturnValue(client);

    await expect(listPublicLibraryBooksForOaiPmh()).rejects.toThrow('10.000 obras');
  });

  it('consulta uma obra OAI-PMH por UUID sem percorrer o catálogo', async () => {
    const id = '11111111-1111-4111-8111-111111111111';
    const filters: Array<[string, unknown]> = [];
    const limits: number[] = [];
    let obraQueries = 0;
    const work = {
      id, livro_id: 'catalog-1', titulo: 'Obra direta', autor: 'Autora QA', editora: null,
      categoria: null, sinopse: null, capa_url: null, publico: null,
      livro: { isbn: null, idioma: null, serie: null, edicao: null, ano_publicacao: null, descricao_fisica: null, local_publicacao: null, classificacao: null, numero_chamada: null, atualizado_em: null },
      exemplares: [],
    };
    const client = {
      from: (table: string) => {
        if (table === 'obras') obraQueries += 1;
        const query: any = {
          select: () => query,
          eq: (field: string, value: unknown) => { filters.push([field, value]); return query; },
          order: () => query,
          limit: (value: number) => { limits.push(value); return query; },
          in: () => query,
          gt: () => query,
          then: (resolve: (result: { data: unknown[]; error: null }) => unknown) => Promise.resolve({
            data: table === 'obras' ? [work] : [], error: null,
          }).then(resolve),
        };
        return query;
      },
    };
    createServiceRoleClient.mockReturnValue(client);

    const books = await listPublicLibraryBooksForOaiPmh(id);

    expect(books).toHaveLength(1);
    expect(books[0]?.id).toBe(id);
    expect(filters).toContainEqual(['id', id]);
    expect(limits).toContain(1);
    expect(obraQueries).toBe(1);
  });
});
