import { createElement, type ReactNode } from 'react';
import { AccessDenied } from '@/components/admin/access-denied';
import { checkModuleAccess } from '@/lib/auth/permissions';

export async function BibliotecaOperationGate({ children }: { children: ReactNode }) {
  const canOperate = await checkModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  if (!canOperate) {
    return createElement(AccessDenied, { title: 'Biblioteca', message: 'A operação exige permissão de operação da Biblioteca.' });
  }
  return children;
}
