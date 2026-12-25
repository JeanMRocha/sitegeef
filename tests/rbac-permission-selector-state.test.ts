import { describe, expect, it } from 'vitest';
import { filterPermissionIdsForModule, getPermissionSelectorModule } from '@/components/admin/rbac/permission-selector-state';

const permissions = [
  { id: 'library-read', modulo: 'biblioteca' },
  { id: 'library-write', modulo: 'biblioteca' },
  { id: 'schedule-read', modulo: 'escalas' },
];

describe('seletor de permissões RBAC', () => {
  it('preserva papel específico quando todas as permissões pertencem ao módulo', () => {
    expect(getPermissionSelectorModule('biblioteca', ['library-read'], permissions)).toBe('biblioteca');
  });

  it('abre papel antigo com permissões cruzadas como multimódulo sem perder seleção', () => {
    const selected = ['library-read', 'schedule-read'];
    expect(getPermissionSelectorModule('biblioteca', selected, permissions)).toBe('geef');
    expect([...filterPermissionIdsForModule(new Set(selected), 'geef', permissions)]).toEqual(selected);
  });

  it('remove seleções de outras áreas ao escolher um módulo específico', () => {
    expect([...filterPermissionIdsForModule(new Set(['library-read', 'schedule-read']), 'biblioteca', permissions)])
      .toEqual(['library-read']);
  });

  it('mantém as permissões selecionadas do módulo atual', () => {
    expect([...filterPermissionIdsForModule(new Set(['library-read', 'library-write']), 'biblioteca', permissions)])
      .toEqual(['library-read', 'library-write']);
  });
});
