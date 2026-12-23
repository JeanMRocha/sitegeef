import { beforeEach, describe, expect, it, vi } from 'vitest';

const { createServiceRoleClient } = vi.hoisted(() => ({ createServiceRoleClient: vi.fn() }));
vi.mock('@/lib/supabase/service-role', () => ({ createServiceRoleClient }));
vi.mock('next/cache', () => ({ unstable_cache: (callback: () => unknown) => callback }));

import { getPublicLibraryOaiIdentifyMetadata } from '@/lib/biblioteca/public-biblioteca';

function query(result: { data: unknown[] | null; error: unknown | null }, calls: unknown[]) {
  const builder: any = {
    select: (selection: string) => { calls.push(['select', selection]); return builder; },
    eq: (field: string, value: unknown) => { calls.push(['eq', field, value]); return builder; },
    order: (field: string, options: unknown) => { calls.push(['order', field, options]); return builder; },
    limit: (value: number) => { calls.push(['limit', value]); return builder; },
    then: (resolve: (value: unknown) => unknown) => Promise.resolve(result).then(resolve),
  };
  return builder;
}

describe('identificação OAI-PMH eficiente', () => {
  beforeEach(() => createServiceRoleClient.mockReset());

  it('consulta somente a obra pública mais antiga e retorna seu datestamp e UUID', async () => {
    const calls: unknown[] = [];
    createServiceRoleClient.mockReturnValue({
      from: (table: string) => {
        calls.push(['from', table]);
        return query({
          data: [{ id: '11111111-1111-4111-8111-111111111111', livro: { atualizado_em: '2020-05-06T23:30:00-03:00' } }],
          error: null,
        }, calls);
      },
    });

    await expect(getPublicLibraryOaiIdentifyMetadata()).resolves.toEqual({
      earliestDatestamp: '2020-05-07',
      sampleWorkId: '11111111-1111-4111-8111-111111111111',
    });
    expect(calls).toContainEqual(['limit', 1]);
    expect(calls).toContainEqual(['eq', 'ativo', true]);
    expect(calls).toContainEqual(['eq', 'livro.ativo', true]);
    expect(calls).toContainEqual(['eq', 'livro.opac_visivel', true]);
    expect(calls).toContainEqual(['order', 'atualizado_em', {
      referencedTable: 'livro', ascending: true, nullsFirst: true,
    }]);
    const selectCall = calls.find((call) => Array.isArray(call) && call[0] === 'select') as unknown[] | undefined;
    expect(selectCall?.[1]).toBe('id,livro:catalogo_livros!inner(atualizado_em,ativo,opac_visivel)');
  });

  it('usa a data inicial e o UUID de reserva quando não há obras públicas', async () => {
    createServiceRoleClient.mockReturnValue({ from: () => query({ data: [], error: null }, []) });
    await expect(getPublicLibraryOaiIdentifyMetadata()).resolves.toEqual({
      earliestDatestamp: '2000-01-01',
      sampleWorkId: null,
    });
  });

  it('falha quando a consulta do repositório não pode ser concluída', async () => {
    createServiceRoleClient.mockReturnValue({
      from: () => query({ data: null, error: new Error('database unavailable') }, []),
    });
    await expect(getPublicLibraryOaiIdentifyMetadata()).rejects.toThrow('Falha ao carregar a identificação do repositório OAI-PMH.');
  });
});
