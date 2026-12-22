import { describe, expect, it, vi } from 'vitest';
const { createServiceRoleClient } = vi.hoisted(() => ({ createServiceRoleClient: vi.fn() }));
vi.mock('@/lib/supabase/service-role', () => ({ createServiceRoleClient }));
vi.mock('next/cache', () => ({ unstable_cache: (callback: () => unknown) => callback }));
import {
  getPublicLibrarySourcePage,
  orderPublicLibraryWorkIds,
} from '@/lib/biblioteca/public-biblioteca';

describe('ordenação do catálogo público paginado', () => {
  it('usa as páginas na ordem inversa sem misturar os limites dos blocos', () => {
    expect(getPublicLibrarySourcePage(1, 4, 'titulo_desc')).toBe(4);
    expect(getPublicLibrarySourcePage(2, 4, 'titulo_desc')).toBe(3);
    expect(getPublicLibrarySourcePage(4, 4, 'titulo_desc')).toBe(1);
  });

  it('mantém as páginas na ordem original para A a Z', () => {
    expect(getPublicLibrarySourcePage(3, 4, 'titulo_asc')).toBe(3);
  });

  it('inverte os registros do bloco para apresentar Z a A', () => {
    const ascendingIds = ['a', 'b', 'c'];
    expect(orderPublicLibraryWorkIds(ascendingIds, 'titulo_desc')).toEqual(['c', 'b', 'a']);
    expect(ascendingIds).toEqual(['a', 'b', 'c']);
  });
});
