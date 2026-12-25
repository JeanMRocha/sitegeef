import { createElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { checkModuleAccess } = vi.hoisted(() => ({ checkModuleAccess: vi.fn() }));
vi.mock('@/lib/auth/permissions', () => ({ checkModuleAccess }));

import { BibliotecaOperationGate } from '@/components/admin/biblioteca-operation-gate';

describe('proteção das telas de operação da Biblioteca', () => {
  beforeEach(() => vi.clearAllMocks());

  it('exibe a tela operacional a quem tem permissão efetiva de operação', async () => {
    checkModuleAccess.mockResolvedValue(true);
    const child = createElement('p', null, 'Importar catálogo');
    const tree = await BibliotecaOperationGate({ children: child });

    expect(checkModuleAccess).toHaveBeenCalledWith('pode_biblioteca_operar', ['bibliotecario']);
    expect(tree).toBe(child);
  });

  it('oculta o formulário e informa a falta de permissão a perfis de consulta', async () => {
    checkModuleAccess.mockResolvedValue(false);
    const tree = await BibliotecaOperationGate({ children: createElement('p', null, 'Importar catálogo') });

    expect(tree).toMatchObject({
      props: {
        title: 'Biblioteca',
        message: 'A operação exige permissão de operação da Biblioteca.',
      },
    });
  });
});
