import { describe, expect, it } from 'vitest';
import { validateBibliotecaAssociationImportCsv } from '@/lib/biblioteca/association-import';

describe('importação CSV de associações da Biblioteca', () => {
  it('aceita as colunas de e-mail e vigência exportadas pelo SLiMS', () => {
    expect(validateBibliotecaAssociationImportCsv(
      'member_id,member_name,member_email,register_date,expire_date\nM-100,Ana,ANA@example.org,2025-01-10,2026-01-09',
    )).toEqual([{ linha: 2, email: 'ana@example.org', inicio_em: '2025-01-10', fim_em: '2026-01-09', status_associacao: 'ativo' }]);
  });

  it('preserva Pending Membership do SLiMS como associação suspensa', () => {
    expect(validateBibliotecaAssociationImportCsv(
      'member_email,register_date,expire_date,is_pending\nana@example.org,2025-01-10,2026-01-09,1',
    )).toEqual([{ linha: 2, email: 'ana@example.org', inicio_em: '2025-01-10', fim_em: '2026-01-09', status_associacao: 'suspenso' }]);
  });

  it('aceita o formato equivalente do GEEF e fim opcional', () => {
    expect(validateBibliotecaAssociationImportCsv(
      'email,inicio_em,fim_em\nana@example.org,2025-01-10,',
    )).toEqual([{ linha: 2, email: 'ana@example.org', inicio_em: '2025-01-10', fim_em: null, status_associacao: 'ativo' }]);
  });

  it.each([
    ['cabeçalho incompleto', 'member_email,expire_date\na@example.org,2026-01-01', 'Cabeçalho inválido'],
    ['e-mail inválido', 'email,inicio_em\ninválido,2025-01-01', 'e-mail válido'],
    ['data inválida', 'email,inicio_em\na@example.org,2025-02-30', 'data válida'],
    ['fim antes do início', 'email,inicio_em,fim_em\na@example.org,2025-02-02,2025-02-01', 'anterior ao início'],
    ['Pending Membership inválido', 'member_email,register_date,is_pending\na@example.org,2025-01-01,2', 'is_pending do SLiMS deve ser 0 ou 1'],
    ['linha duplicada por e-mail', 'email,inicio_em\na@example.org,2025-01-01\nA@example.org,2025-02-01', 'E-mail repetido'],
  ])('recusa %s com erro por linha/cabeçalho', (_case, csv, message) => {
    expect(() => validateBibliotecaAssociationImportCsv(csv)).toThrow(message);
  });
});
