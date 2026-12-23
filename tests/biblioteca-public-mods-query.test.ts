import { beforeEach, describe, expect, it, vi } from 'vitest';

const { createServiceRoleClient } = vi.hoisted(() => ({ createServiceRoleClient: vi.fn() }));
vi.mock('@/lib/supabase/service-role', () => ({ createServiceRoleClient }));
vi.mock('next/cache', () => ({ unstable_cache: (callback: (...args: unknown[]) => unknown) => callback }));

import { getPublicLibraryModsRecord } from '@/lib/biblioteca/public-biblioteca';

const workId = '11111111-2222-4333-8444-555555555555';
const catalogId = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

describe('consulta pública dos autores MODS', () => {
  beforeEach(() => vi.resetAllMocks());

  it('carrega autores ativos por ordem e papel só para a obra OPAC solicitada', async () => {
    const selected: Array<{ table: string; fields: string }> = [];
    const relationAuthors = [
      { livro_id: catalogId, ordem: 2, papel: 'tradutor', autor: { nome: 'Tradutora QA', ativo: true } },
      { livro_id: catalogId, ordem: 1, papel: 'autor', autor: { nome: 'Autor Principal QA', ativo: true } },
      { livro_id: catalogId, ordem: 3, papel: 'editor', autor: { nome: 'Autor Inativo QA', ativo: false } },
    ];
    const work = {
      id: workId, livro_id: catalogId, titulo: 'Obra QA', autor: 'Autor Principal QA', editora: null,
      categoria: null, sinopse: null, capa_url: null, publico: null,
      livro: { isbn: null, idioma: null, serie: null, edicao: null, ano_publicacao: 2026, descricao_fisica: null, local_publicacao: null, classificacao: null, numero_chamada: null, atualizado_em: null },
      exemplares: [],
    };
    const client = {
      from: (table: string) => {
        const query = {
          select: (fields: string) => { selected.push({ table, fields }); return query; },
          eq: () => query,
          order: () => query,
          limit: () => query,
          in: () => query,
          then: (resolve: (result: { data: unknown[]; error: null }) => unknown) => {
            const data = table === 'obras' ? [work]
              : table === 'catalogo_livro_autores' ? relationAuthors
                : [];
            return Promise.resolve({ data, error: null }).then(resolve);
          },
        };
        return query;
      },
    };
    createServiceRoleClient.mockReturnValue(client);

    const record = await getPublicLibraryModsRecord(workId);

    expect(record?.autores).toEqual([
      { nome: 'Autor Principal QA', papel: 'autor', ordem: 1 },
      { nome: 'Tradutora QA', papel: 'tradutor', ordem: 2 },
    ]);
    expect(selected.find((item) => item.table === 'catalogo_livro_autores')?.fields)
      .toContain('autor:catalogo_autores(nome,ativo)');
    expect(selected.find((item) => item.table === 'obras')?.fields)
      .toContain('catalogo_livros!inner');
  });

  it('retorna null sem consultar o banco para uma ID inválida', async () => {
    createServiceRoleClient.mockImplementation(() => { throw new Error('must not query'); });

    await expect(getPublicLibraryModsRecord('not-a-uuid')).resolves.toBeNull();
    expect(createServiceRoleClient).not.toHaveBeenCalled();
  });
});
