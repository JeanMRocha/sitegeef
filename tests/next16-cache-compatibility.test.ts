import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ revalidateTag: vi.fn(), revalidatePath: vi.fn() }));
vi.mock('next/cache', () => mocks);

import {
  invalidateAdminDashboardCache,
  invalidateAdminBibliotecaCache,
  invalidateAdminDocumentosCache,
  invalidateAdminApseCache,
  invalidateAdminAtendimentoCache,
  invalidateMusicasCache,
} from '@/lib/admin/cache';
import { invalidateUserAreaCache } from '@/lib/areas/invalidate-user-area';

describe('Next.js 16 immediate cache invalidation', () => {
  it('expires changed data immediately for both admin and public/user views', () => {
    invalidateAdminDashboardCache();
    invalidateAdminBibliotecaCache();
    invalidateAdminDocumentosCache();
    invalidateAdminApseCache();
    invalidateAdminAtendimentoCache();
    invalidateMusicasCache();
    invalidateUserAreaCache();
    expect(mocks.revalidateTag.mock.calls).toHaveLength(15);
    for (const [, options] of mocks.revalidateTag.mock.calls) {
      expect(options).toEqual({ expire: 0 });
    }
    expect(mocks.revalidateTag).toHaveBeenCalledWith('public-library-books', { expire: 0 });
    expect(mocks.revalidateTag).toHaveBeenCalledWith('user-area', { expire: 0 });
  });
});
