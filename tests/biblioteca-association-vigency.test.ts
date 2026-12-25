import { describe, expect, it } from 'vitest';
import { canRenewLibraryAssociation, getLibraryAssociationVigency } from '@/lib/biblioteca/association-vigency';

describe('vigência das associações da Biblioteca', () => {
  const today = '2026-12-21';
  it('classifica início futuro, período vigente e prazo encerrado', () => {
    expect(getLibraryAssociationVigency({ status: 'ativo', inicio_em: '2026-12-22', fim_em: null }, today)).toBe('a_iniciar');
    expect(getLibraryAssociationVigency({ status: 'ativo', inicio_em: today, fim_em: today }, today)).toBe('vigente');
    expect(getLibraryAssociationVigency({ status: 'ativo', inicio_em: '2026-01-01', fim_em: '2026-12-20' }, today)).toBe('vencida');
  });

  it('mantém estados suspenso e encerrado independentes das datas', () => {
    expect(getLibraryAssociationVigency({ status: 'suspenso', inicio_em: '2026-01-01', fim_em: null }, today)).toBe('suspensa');
    expect(getLibraryAssociationVigency({ status: 'encerrado', inicio_em: '2026-01-01', fim_em: null }, today)).toBe('encerrada');
  });

  it('oferece renovação para ativa vencida ou encerrada automaticamente após o prazo', () => {
    expect(canRenewLibraryAssociation({ status: 'ativo', inicio_em: '2026-01-01', fim_em: null }, today)).toBe(true);
    expect(canRenewLibraryAssociation({ status: 'ativo', inicio_em: '2026-01-01', fim_em: '2026-12-20' }, today)).toBe(true);
    expect(canRenewLibraryAssociation({ status: 'encerrado', inicio_em: '2026-01-01', fim_em: '2026-12-20' }, today)).toBe(true);
  });

  it('não oferece renovação para encerrada sem fim, suspensa ou ainda vigente', () => {
    expect(canRenewLibraryAssociation({ status: 'encerrado', inicio_em: '2026-01-01', fim_em: null }, today)).toBe(false);
    expect(canRenewLibraryAssociation({ status: 'suspenso', inicio_em: '2026-01-01', fim_em: '2026-12-20' }, today)).toBe(false);
    expect(canRenewLibraryAssociation({ status: 'encerrado', inicio_em: '2026-01-01', fim_em: today }, today)).toBe(false);
    expect(canRenewLibraryAssociation({ status: 'ativo', inicio_em: '2026-12-22', fim_em: null }, today)).toBe(false);
  });
});
