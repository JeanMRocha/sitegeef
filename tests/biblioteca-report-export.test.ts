import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getBibliotecaEmprestimosParaExportacao, getBibliotecaRelatorio, getBibliotecaRelatorioAgregado, getBibliotecaRelatorioAssociacao, getBibliotecaRelatorioAquisicoes, getBibliotecaRelatorioFinanceiro, getBibliotecaRelatorioInventario, getBibliotecaRelatorioSeriados, getBibliotecaRelatorioTendencia } = vi.hoisted(() => ({
  getBibliotecaEmprestimosParaExportacao: vi.fn(),
  getBibliotecaRelatorio: vi.fn(),
  getBibliotecaRelatorioAgregado: vi.fn(),
  getBibliotecaRelatorioAquisicoes: vi.fn(),
  getBibliotecaRelatorioAssociacao: vi.fn(),
  getBibliotecaRelatorioFinanceiro: vi.fn(),
  getBibliotecaRelatorioInventario: vi.fn(),
  getBibliotecaRelatorioSeriados: vi.fn(),
  getBibliotecaRelatorioTendencia: vi.fn(),
}));

vi.mock('@/app/admin/biblioteca/actions', () => ({
  getBibliotecaEmprestimosParaExportacao,
  getBibliotecaRelatorio,
  getBibliotecaRelatorioAgregado,
  getBibliotecaRelatorioAquisicoes,
  getBibliotecaRelatorioAssociacao,
  getBibliotecaRelatorioFinanceiro,
  getBibliotecaRelatorioInventario,
  getBibliotecaRelatorioSeriados,
  getBibliotecaRelatorioTendencia,
}));

import { GET } from '@/app/api/admin/biblioteca/relatorios/route';
import { BibliotecaReportFilterError, validateBibliotecaReportFilters } from '@/lib/biblioteca/report-filters';

describe('exportação CSV dos relatórios da Biblioteca', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getBibliotecaRelatorioAgregado.mockResolvedValue([]);
    getBibliotecaRelatorioAquisicoes.mockResolvedValue([]);
    getBibliotecaRelatorioTendencia.mockResolvedValue([]);
    getBibliotecaRelatorioAssociacao.mockResolvedValue([]);
    getBibliotecaRelatorioFinanceiro.mockResolvedValue({ multasGeradas: 2, valorMultasGeradas: 15, multasPendentes: 1, valorMultasPendentes: 10, recebimentos: 1, valorRecebido: 5 });
    getBibliotecaRelatorioInventario.mockResolvedValue([]);
    getBibliotecaRelatorioSeriados.mockResolvedValue([]);
  });

  it('exporta empréstimos completos com escape de CSV e neutralização de fórmulas', async () => {
    getBibliotecaRelatorio.mockResolvedValue({
      obrasAtivas: 1,
      exemplaresTotal: 1,
      exemplaresDisponiveis: 0,
      exemplaresEmprestados: 1,
      emprestimosAbertosCount: 1,
      emprestimosAtrasadosCount: 1,
      reservasAguardando: 0,
      associadosAtivos: 1,
      multasPendentes: 0,
    });
    getBibliotecaEmprestimosParaExportacao.mockResolvedValue([{
      data_retirada: '2026-11-20',
      prazo_devolucao: '2026-12-01',
      pessoas: { nome: 'Leitor QA' },
      exemplares: { codigo: 'A,"B', obra: { titulo: '=1+1' } },
    }]);

    const response = await GET(new Request('http://localhost/api/admin/biblioteca/relatorios'));
    const bytes = new Uint8Array(await response.clone().arrayBuffer());
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/csv');
    expect(body).toContain('"\'=1+1","A,""B","2026-11-20","Leitor QA"');
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(getBibliotecaEmprestimosParaExportacao).toHaveBeenCalledOnce();
  });

  it('aplica o período escolhido ao relatório e à exportação', async () => {
    getBibliotecaRelatorio.mockResolvedValue({});
    getBibliotecaEmprestimosParaExportacao.mockResolvedValue([]);

    await GET(new Request('http://localhost/api/admin/biblioteca/relatorios?from=2026-11-01&to=2026-11-30'));

    expect(getBibliotecaRelatorio).toHaveBeenCalledWith({ from: '2026-11-01', to: '2026-11-30' });
    expect(getBibliotecaEmprestimosParaExportacao).toHaveBeenCalledWith({ from: '2026-11-01', to: '2026-11-30' });
  });

  it('aplica localização e assunto ao relatório e à exportação', async () => {
    getBibliotecaRelatorio.mockResolvedValue({});
    getBibliotecaEmprestimosParaExportacao.mockResolvedValue([]);
    const filters = {
      locationId: '11111111-1111-4111-8111-111111111111',
      subjectId: '22222222-2222-4222-8222-222222222222',
    };

    await GET(new Request(`http://localhost/api/admin/biblioteca/relatorios?locationId=${filters.locationId}&subjectId=${filters.subjectId}`));

    expect(getBibliotecaRelatorio).toHaveBeenCalledWith(filters);
    expect(getBibliotecaEmprestimosParaExportacao).toHaveBeenCalledWith(filters);
  });

  it('recusa exportação que excede o limite de tamanho CSV', async () => {
    getBibliotecaRelatorio.mockResolvedValue({});
    getBibliotecaEmprestimosParaExportacao.mockResolvedValue([{
      data_retirada: '2026-11-20', prazo_devolucao: '2026-12-01',
      pessoas: { nome: 'Leitor QA' }, exemplares: { codigo: 'EX-1', obra: { titulo: 'x'.repeat(1_000_001) } },
    }]);
    const response = await GET(new Request('http://localhost/api/admin/biblioteca/relatorios?datasets=abertos'));
    expect(response.status).toBe(413);
  });

  it('exporta somente os datasets escolhidos e não consulta linhas quando estão ocultas', async () => {
    getBibliotecaRelatorio.mockResolvedValue({ obrasAtivas: 3, reservasAguardando: 7 });
    getBibliotecaEmprestimosParaExportacao.mockResolvedValue([]);

    const response = await GET(new Request('http://localhost/api/admin/biblioteca/relatorios?datasets=gerais'));
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(body).toContain('reservas_aguardando');
    expect(body).not.toContain('obras_ativas');
    expect(getBibliotecaEmprestimosParaExportacao).not.toHaveBeenCalled();
  });

  it('inclui fórmulas permitidas no CSV', async () => {
    getBibliotecaRelatorio.mockResolvedValue({ exemplaresTotal: 12, exemplaresDisponiveis: 9 });
    const formulas = [{ nome: 'Disponibilidade calculada', expressao: '(exemplaresDisponiveis / exemplaresTotal) * 100' }];
    const query = new URLSearchParams({ formulas: JSON.stringify(formulas) });
    const response = await GET(new Request(`http://localhost/api/admin/biblioteca/relatorios?${query}`));
    const body = await response.text();
    expect(response.status).toBe(200);
    expect(body).toContain('"formula","Disponibilidade calculada","75"');
  });

  it('exporta a agregação escolhida e não aceita uma dimensão fora da lista', async () => {
    getBibliotecaRelatorio.mockResolvedValue({});
    getBibliotecaRelatorioAgregado.mockResolvedValue([{ label: 'Livro', obras: 3, exemplares: 8 }]);
    const response = await GET(new Request('http://localhost/api/admin/biblioteca/relatorios?breakdown=tipo_material'));
    const body = await response.text();
    expect(response.status).toBe(200);
    expect(getBibliotecaRelatorioAgregado).toHaveBeenCalledWith('tipo_material', {});
    expect(body).toContain('"agregacao","tipo_material:Livro","3"');
    expect(body).toContain('"8"');

    getBibliotecaRelatorioAgregado.mockClear();
    await GET(new Request('http://localhost/api/admin/biblioteca/relatorios?breakdown=service_role'));
    expect(getBibliotecaRelatorioAgregado).toHaveBeenCalledWith(null, {});
  });

  it('exporta o cruzamento de circulação por situação de associação com os filtros aplicados', async () => {
    getBibliotecaRelatorio.mockResolvedValue({});
    getBibliotecaEmprestimosParaExportacao.mockResolvedValue([]);
    getBibliotecaRelatorioAssociacao.mockResolvedValue([{
      grupo: 'Dentro da vigência cadastrada', emprestimos: 4, pessoas: 2, devolvidos: 2, em_aberto: 2, atrasados: 1,
    }]);

    const response = await GET(new Request('http://localhost/api/admin/biblioteca/relatorios?datasets=associacao&from=2026-11-01'));
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(getBibliotecaRelatorioAssociacao).toHaveBeenCalledWith({ from: '2026-11-01' });
    expect(body).toContain('"associacao","Dentro da vigência cadastrada","4"');
    expect(body).toContain('pessoas: 2; devolvidos: 2; em aberto: 2; atrasados: 1');
  });

  it('exporta totais financeiros da circulação somente quando o conjunto está selecionado', async () => {
    const response = await GET(new Request('http://localhost/api/admin/biblioteca/relatorios?datasets=financeiro&from=2026-12-01&locationId=11111111-1111-4111-8111-111111111111'));
    const body = await response.text();
    expect(response.status).toBe(200);
    expect(getBibliotecaRelatorioFinanceiro).toHaveBeenCalledWith({ from: '2026-12-01', locationId: '11111111-1111-4111-8111-111111111111' });
    expect(body).toContain('"financeiro","multas_geradas","2"');
    expect(body).toContain('valor: 15');
    expect(body).toContain('"financeiro","recebimentos","1"');
  });

  it('exporta tendências mensais quando o dataset está selecionado', async () => {
    getBibliotecaRelatorio.mockResolvedValue({});
    getBibliotecaRelatorioTendencia.mockResolvedValue([
      { mes: '2026-11-01', emprestimos: 7, devolucoes: 4 },
    ]);
    const response = await GET(new Request('http://localhost/api/admin/biblioteca/relatorios?datasets=tendencias'));
    const body = await response.text();
    expect(response.status).toBe(200);
    expect(getBibliotecaRelatorioTendencia).toHaveBeenCalledWith({});
    expect(body).toContain('"tendencia","emprestimos","7"');
    expect(body).toContain('devoluções: 4');
  });

  it('exporta o resumo agregado de inventário sem título, código ou pessoa', async () => {
    getBibliotecaRelatorio.mockResolvedValue({});
    getBibliotecaRelatorioInventario.mockResolvedValue([{
      estado: 'concluido', sessoes: 2, exemplares_esperados: 15, localizados: 11,
      nao_localizados: 2, extras: 3, pendentes: 0,
    }]);

    const response = await GET(new Request('http://localhost/api/admin/biblioteca/relatorios?datasets=inventario&from=2026-12-01'));
    const body = await response.text();
    expect(response.status).toBe(200);
    expect(getBibliotecaRelatorioInventario).toHaveBeenCalledWith({ from: '2026-12-01' });
    expect(body).toContain('"inventario","concluido","2"');
    expect(body).toContain('esperados: 15; localizados: 11; não localizados: 2; extras: 3; pendentes: 0');
    expect(body).not.toContain('codigo_exemplar');
    expect(body).not.toContain('operador');
  });

  it('exporta totais operacionais de assinaturas e fascículos somente quando selecionados', async () => {
    getBibliotecaRelatorioSeriados.mockResolvedValue([{
      fornecedor: 'Fornecedor QA', assinaturas: 2, fasciculos_esperados: 12, recebidos: 9,
      pendentes: 3, atrasados: 1, taxa_recebimento: 75, atraso_medio_dias: 2.5, atraso_mediano_dias: 2,
    }]);
    const response = await GET(new Request('http://localhost/api/admin/biblioteca/relatorios?datasets=seriados&from=2026-12-01&to=2026-12-31'));
    const body = await response.text();
    expect(response.status).toBe(200);
    expect(getBibliotecaRelatorioSeriados).toHaveBeenCalledWith({ from: '2026-12-01', to: '2026-12-31' });
    expect(body).toContain('"seriados","Fornecedor QA","2"');
    expect(body).toContain('taxa de recebimento (%): 75');
    expect(body).not.toContain('valor_pago');
  });

  it('exporta apenas quantidades operacionais de aquisições por situação', async () => {
    getBibliotecaRelatorioAquisicoes.mockResolvedValue([{
      status: 'recebido', pedidos: 3, itens: 5, quantidade_solicitada: 17, quantidade_recebida: 17,
    }]);
    const response = await GET(new Request('http://localhost/api/admin/biblioteca/relatorios?datasets=aquisicoes&from=2026-12-01'));
    const body = await response.text();
    expect(response.status).toBe(200);
    expect(getBibliotecaRelatorioAquisicoes).toHaveBeenCalledWith({ from: '2026-12-01' });
    expect(body).toContain('"aquisicoes","recebido","3"');
    expect(body).toContain('quantidade solicitada: 17; quantidade recebida: 17');
    expect(body).not.toContain('preco_unitario');
  });

  it('restringe linhas ao conjunto de empréstimos atrasados', async () => {
    getBibliotecaRelatorio.mockResolvedValue({});
    getBibliotecaEmprestimosParaExportacao.mockResolvedValue([
      { data_retirada: '2026-01-01', prazo_devolucao: '2026-01-07', pessoas: { nome: 'Atrasado' } },
      { data_retirada: '2026-12-20', prazo_devolucao: '2027-01-01', pessoas: { nome: 'Em dia' } },
    ]);

    const response = await GET(new Request('http://localhost/api/admin/biblioteca/relatorios?datasets=atrasados'));
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(body).toContain('Atrasado');
    expect(body).not.toContain('Em dia');
  });

  it('exporta apenas a métrica selecionada', async () => {
    getBibliotecaRelatorio.mockResolvedValue({ obrasAtivas: 3, exemplaresTotal: 9 });
    getBibliotecaEmprestimosParaExportacao.mockResolvedValue([]);

    const response = await GET(new Request('http://localhost/api/admin/biblioteca/relatorios?metrics=obrasAtivas'));
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(body).toContain('obras_ativas');
    expect(body).not.toContain('exemplares_total');
  });

  it('exporta proporções derivadas com o identificador CSV estável', async () => {
    getBibliotecaRelatorio.mockResolvedValue({ disponibilidadePercentual: 42.9, exemplaresTotal: 7 });
    getBibliotecaEmprestimosParaExportacao.mockResolvedValue([]);

    const response = await GET(new Request('http://localhost/api/admin/biblioteca/relatorios?datasets=acervo&metrics=disponibilidadePercentual'));
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(body).toContain('disponibilidade_percentual');
    expect(body).toContain('42.9');
    expect(body).not.toContain('exemplares_total');
  });

  it('valida datas impossíveis e IDs de filtros antes da consulta', () => {
    expect(() => validateBibliotecaReportFilters({ from: '2026-02-30' })).toThrow('Informe datas válidas');
    expect(() => validateBibliotecaReportFilters({ locationId: 'nao-e-uuid' })).toThrow('localização ou assunto válido');
    expect(() => validateBibliotecaReportFilters({
      from: '2026-11-30',
      to: '2026-11-01',
    })).toThrow('A data inicial deve vir antes');
  });

  it('bloqueia a exportação quando a autorização do módulo falha', async () => {
    getBibliotecaRelatorio.mockRejectedValue(new Error('Access denied: pode_biblioteca required'));

    const response = await GET(new Request('http://localhost/api/admin/biblioteca/relatorios'));

    expect(response.status).toBe(403);
    expect(getBibliotecaEmprestimosParaExportacao).not.toHaveBeenCalled();
  });

  it('retorna 400 para filtro inválido sem tratar como falha de autorização', async () => {
    getBibliotecaRelatorio.mockRejectedValue(new BibliotecaReportFilterError('Informe datas válidas para o relatório.'));
    const response = await GET(new Request('http://localhost/api/admin/biblioteca/relatorios?from=invalid'));
    expect(response.status).toBe(400);
    expect(getBibliotecaEmprestimosParaExportacao).not.toHaveBeenCalled();
  });

  it('retorna 500 para falha de consulta do relatório', async () => {
    getBibliotecaRelatorio.mockRejectedValue(new Error('database unavailable'));
    const response = await GET(new Request('http://localhost/api/admin/biblioteca/relatorios'));
    expect(response.status).toBe(500);
  });
});
