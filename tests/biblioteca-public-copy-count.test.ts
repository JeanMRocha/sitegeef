import { describe, expect, it, vi } from 'vitest';

vi.mock('next/cache', () => ({ unstable_cache: (callback: () => unknown) => callback }));

import { countAvailableLibraryCopies, type PublicLibraryBook } from '@/lib/biblioteca/public-biblioteca';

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
});
