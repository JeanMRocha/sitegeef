import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getBibliotecaAssociationExportBatch } = vi.hoisted(() => ({ getBibliotecaAssociationExportBatch: vi.fn() }));
vi.mock('@/app/admin/biblioteca/associados/export-actions', () => ({ getBibliotecaAssociationExportBatch }));

import { GET } from '@/app/api/admin/biblioteca/associados/exportar/route';

const row = (nome: string, codigo_cartao: string) => ({
  nome,
  codigo_cartao,
  tipo_associacao: 'Associado',
  status: 'ativo',
  circulacao_bloqueada: false,
  inicio_em: '2026-12-01',
  fim_em: null,
});

describe('exportação CSV das associações da Biblioteca', () => {
  beforeEach(() => vi.clearAllMocks());

  it('exporta lotes com busca, neutraliza fórmulas e não inclui outros dados pessoais', async () => {
    getBibliotecaAssociationExportBatch
      .mockResolvedValueOnce(Array.from({ length: 1000 }, (_, index) => row(index === 0 ? '=2+2' : `Pessoa ${index}`, `GEEF-BIB-${String(index).padStart(8, '0')}`)))
      .mockResolvedValueOnce([row('Pessoa final', 'GEEF-BIB-99999999')]);
    const response = await GET(new Request('http://localhost/api/admin/biblioteca/associados/exportar?search=Equipe'));
    const csv = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(response.headers.get('content-disposition')).toContain('biblioteca-associados.csv');
    expect(csv).toContain('"pessoa","codigo_carteirinha","tipo_associacao"');
    expect(csv).toContain('"\'=2+2"');
    expect(csv).toContain('"Pessoa final"');
    expect(csv).not.toMatch(/email|cpf|documento|observacao/i);
    expect(getBibliotecaAssociationExportBatch).toHaveBeenNthCalledWith(1, 'Equipe', 0);
    expect(getBibliotecaAssociationExportBatch).toHaveBeenNthCalledWith(2, 'Equipe', 1000);
  });

  it('recusa busca longa antes de consultar o banco', async () => {
    const response = await GET(new Request(`http://localhost/api/admin/biblioteca/associados/exportar?search=${'a'.repeat(121)}`));
    expect(response.status).toBe(400);
    expect(getBibliotecaAssociationExportBatch).not.toHaveBeenCalled();
  });

  it('não exporta para perfil sem permissão de operação', async () => {
    getBibliotecaAssociationExportBatch.mockRejectedValue(new Error('Access denied: pode_biblioteca_operar required'));
    const response = await GET(new Request('http://localhost/api/admin/biblioteca/associados/exportar'));
    expect(response.status).toBe(403);
    expect(getBibliotecaAssociationExportBatch).toHaveBeenCalledOnce();
  });

  it('recusa mais de 100 mil linhas e interrompe a exportação', async () => {
    getBibliotecaAssociationExportBatch.mockImplementation((_search: string, offset: number) =>
      offset === 100_000 ? [row('Excesso', 'GEEF-BIB-99999999')] : Array.from({ length: 1000 }, (_, index) => row(`Pessoa ${offset + index}`, `GEEF-BIB-${String(offset + index).padStart(8, '0')}`)));
    const response = await GET(new Request('http://localhost/api/admin/biblioteca/associados/exportar'));
    expect(response.status).toBe(413);
    expect(getBibliotecaAssociationExportBatch).toHaveBeenCalledTimes(101);
  });
});
