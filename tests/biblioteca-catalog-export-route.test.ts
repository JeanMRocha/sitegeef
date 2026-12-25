import { beforeEach, describe, expect, it, vi } from 'vitest';

const { requireModuleAccess, createServiceRoleClient } = vi.hoisted(() => ({
  requireModuleAccess: vi.fn(),
  createServiceRoleClient: vi.fn(),
}));

vi.mock('@/lib/auth/permissions', () => ({ requireModuleAccess }));
vi.mock('@/lib/supabase/service-role', () => ({ createServiceRoleClient }));

import { GET } from '@/app/api/admin/biblioteca/catalogo/exportar/route';
import { parseBibliotecaCsv } from '@/lib/biblioteca/csv';

describe('exportação administrativa do catálogo da Biblioteca', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireModuleAccess.mockResolvedValue(undefined);
    createServiceRoleClient.mockReturnValue({ from: vi.fn() });
  });

  it('valida o tipo de exportação antes de consultar o banco', async () => {
    const response = await GET(new Request('http://localhost/api/admin/biblioteca/catalogo/exportar?tipo=desconhecido'));
    expect(response.status).toBe(400);
    expect(createServiceRoleClient).not.toHaveBeenCalled();
  });

  it('bloqueia quem não tem acesso à Biblioteca', async () => {
    requireModuleAccess.mockRejectedValue(new Error('Access denied: pode_biblioteca_operar required'));
    const response = await GET(new Request('http://localhost/api/admin/biblioteca/catalogo/exportar?tipo=bibliografia'));
    expect(response.status).toBe(403);
    expect(requireModuleAccess).toHaveBeenCalledWith('pode_biblioteca_operar', ['bibliotecario']);
    expect(createServiceRoleClient).not.toHaveBeenCalled();
  });

  it('exporta somente a janela solicitada e valida os limites antes de consultar o banco', async () => {
    const ranges: Array<[number, number]> = [];
    const work = { id: 'work-1', capa_url: null, livro: [{ id: 'book-1', titulo: 'Obra QA' }] };
    const from = vi.fn(() => {
      const query = {
        select: () => query,
        order: () => query,
        range: async (start: number, end: number) => {
          ranges.push([start, end]);
          return { data: [work], error: null };
        },
        in: async () => ({ data: [], error: null }),
      };
      return query;
    });
    createServiceRoleClient.mockReturnValue({ from });

    const response = await GET(new Request('http://localhost/api/admin/biblioteca/catalogo/exportar?tipo=bibliografia&inicio=2500&limite=50'));

    expect(response.status).toBe(200);
    expect(ranges).toEqual([[2500, 2549]]);
    expect(requireModuleAccess).toHaveBeenCalledWith('pode_biblioteca_operar', ['bibliotecario']);

    for (const params of ['inicio=-1&limite=1', 'inicio=0&limite=100001', 'inicio=1000001&limite=1', 'inicio=0&limite=abc']) {
      createServiceRoleClient.mockClear();
      const invalid = await GET(new Request(`http://localhost/api/admin/biblioteca/catalogo/exportar?tipo=bibliografia&${params}`));
      expect(invalid.status).toBe(400);
      expect(createServiceRoleClient).not.toHaveBeenCalled();
    }
  });

  it('interrompe a exportação CSV que ultrapassa 25 MB', async () => {
    const exemplar = {
      codigo: 'x'.repeat(25_000_001),
      situacao: 'disponivel',
      obra: [{ id: 'work-1', titulo: 'Obra QA', livro: [{ titulo: 'Obra QA' }] }],
    };
    const from = vi.fn(() => ({ select: () => ({ order: () => ({ range: async () => ({ data: [exemplar], error: null }) }) }) }));
    createServiceRoleClient.mockReturnValue({ from });

    const response = await GET(new Request('http://localhost/api/admin/biblioteca/catalogo/exportar?tipo=exemplares&limite=1'));

    expect(response.status).toBe(413);
    expect(await response.json()).toEqual({ error: 'A exportação ultrapassou o limite de 25 MB; reduza a quantidade de registros por arquivo.' });
  });

  it('exporta valores personalizados públicos e internos na coluna de intercâmbio', async () => {
    const work = { id: 'work-1', capa_url: 'https://covers.openlibrary.org/b/id/12345-M.jpg', livro: [{ id: 'book-1', titulo: 'Obra QA', autor: 'Equipe QA', editora: null, isbn: null, categoria: null, sinopse: null, publico: null, tipo_material: null, colecao: null, idioma: null, serie: null, edicao: '2ª edição', ano_publicacao: 1984, descricao_fisica: '256 páginas; 21 cm', local_publicacao: 'Rio de Janeiro', classificacao: '133.9', numero_chamada: 'K18 e.2' }] };
    const from = vi.fn((table: string) => {
      let selection = '';
      const query = {
        select: (value: string) => { selection = value; return query; },
        order: () => query,
        range: async () => ({ data: [work], error: null }),
        in: async () => {
          if (table === 'obras' && selection.includes('exemplares(codigo)')) return { data: [{ livro_id: 'book-1', exemplares: [] }], error: null };
          if (table === 'catalogo_livro_campos_personalizados') return { data: [
            { livro_id: 'book-1', valor: 'Público QA', campo: { nome: 'Acervo', ativo: true } },
            { livro_id: 'book-1', valor: 'Interno QA', campo: { nome: 'Nota privada', ativo: true } },
          ], error: null };
          return { data: [], error: null };
        },
      };
      return query;
    });
    createServiceRoleClient.mockReturnValue({ from });

    const response = await GET(new Request('http://localhost/api/admin/biblioteca/catalogo/exportar?tipo=bibliografia'));
    const rows = parseBibliotecaCsv(await response.text());
    const customColumn = rows[0].indexOf('campos_personalizados');
    const coverColumn = rows[0].indexOf('capa_url');

    expect(response.status).toBe(200);
    expect(customColumn).toBeGreaterThan(-1);
    expect(rows[1][coverColumn]).toBe('https://covers.openlibrary.org/b/id/12345-M.jpg');
    expect(JSON.parse(rows[1][customColumn])).toEqual({ Acervo: 'Público QA', 'Nota privada': 'Interno QA' });
    expect(rows[0].slice(-6)).toEqual(['edicao', 'ano_publicacao', 'descricao_fisica', 'local_publicacao', 'classificacao', 'numero_chamada']);
    expect(rows[1].slice(-6)).toEqual(['2ª edição', '1984', '256 páginas; 21 cm', 'Rio de Janeiro', '133.9', 'K18 e.2']);
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
  });

  it('exporta dados de aquisição junto aos exemplares', async () => {
    const exemplar = { codigo: 'QA-ITEM-1', situacao: 'disponivel', conservacao: 'Boa', localizacao: 'Estante', origem: 'compra', fornecedor: 'Distribuidora QA', numero_pedido: 'PED-1', data_pedido: '2026-12-01', data_recebimento: '2026-12-05', numero_fatura: 'NF-1', data_fatura: '2026-12-03', preco_aquisicao: 42.5, obra: [{ id: 'work-1', titulo: 'Obra QA', autor: 'Equipe QA', isbn: null, livro: [{ titulo: 'Obra QA' }] }] };
    const from = vi.fn(() => ({ select: () => ({ order: () => ({ range: async () => ({ data: [exemplar], error: null }) }) }) }));
    createServiceRoleClient.mockReturnValue({ from });
    const response = await GET(new Request('http://localhost/api/admin/biblioteca/catalogo/exportar?tipo=exemplares'));
    const rows = parseBibliotecaCsv(await response.text());
    expect(rows[0].slice(-7)).toEqual(['fornecedor', 'numero_pedido', 'data_pedido', 'data_recebimento', 'numero_fatura', 'data_fatura', 'preco_aquisicao']);
    expect(rows[1].slice(-7)).toEqual(['Distribuidora QA', 'PED-1', '2026-12-01', '2026-12-05', 'NF-1', '2026-12-03', '42.5']);
  });
});
