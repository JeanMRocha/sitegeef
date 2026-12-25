import { beforeEach, describe, expect, it, vi } from 'vitest';

const { requireModuleAccess, createServiceRoleClient, createClient } = vi.hoisted(() => ({
  requireModuleAccess: vi.fn(),
  createServiceRoleClient: vi.fn(),
  createClient: vi.fn(),
}));

vi.mock('next/cache', async (importOriginal) => {
  const actual = await importOriginal<typeof import('next/cache')>();
  return { ...actual, revalidatePath: vi.fn(), revalidateTag: vi.fn(), unstable_cache: (callback: (...args: any[]) => any) => callback };
});
vi.mock('@/lib/auth/permissions', () => ({ requireModuleAccess }));
vi.mock('@/lib/supabase/service-role', () => ({ createServiceRoleClient }));
vi.mock('@/lib/supabase/server', () => ({ createClient }));
vi.mock('@/lib/admin/cache', () => ({ invalidateAdminBibliotecaCache: vi.fn() }));
vi.mock('@/lib/areas/invalidate-user-area', () => ({ invalidateUserAreaCache: vi.fn() }));

import { createBibliotecaAssociacao, createBibliotecaTipoAssociacao, createExemplar, createObra, deleteExemplar, getBibliotecaAssociacoes, getBibliotecaCirculacaoLista, getBibliotecaConfiguracoes, getBibliotecaEmprestimosParaExportacao, getBibliotecaHistoricoAssociacao, getBibliotecaMultas, getBibliotecaRelatorio, getBibliotecaRelatorioAquisicoes, getBibliotecaRelatorioFinanceiro, getBibliotecaRelatorioInventario, getBibliotecaRelatorioSeriados, getBibliotecaRelatorioTendencia, getBibliotecaTiposAssociacao, renewBibliotecaAssociacao, resolveBibliotecaPessoaPorCarteirinha, saveBibliotecaConfiguracoes, setBibliotecaTipoAssociacaoActive, setBibliotecaTipoAssociacaoVigencia, toggleObraStatus, updateBibliotecaAssociacaoCirculacao, updateBibliotecaAssociacaoTipo, updateExemplar, updateObra, updateBibliotecaAssociacaoStatus } from '@/app/admin/biblioteca/actions';
import { getAcquisitionReport, registerAcquisitionQuote, saveMinimumAcquisitionQuotes, selectAcquisitionQuote, transitionAcquisitionOrder } from '@/app/admin/biblioteca/aquisicoes/actions';
import { createEmprestimo, devolverEmprestimo, devolverEmprestimoPorCodigo, getBibliotecaLoanRules, updateEmprestimo } from '@/app/admin/biblioteca/emprestimos/actions';
import { cancelSerialIssue, closeSerialSubscription, createSerialSubscription, generateSerialIssues, getSeriados, receiveSerialIssue, updateSerialSubscription } from '@/app/admin/biblioteca/seriados/actions';
import { cancelarReserva, confirmarReserva, createReserva } from '@/app/admin/biblioteca/reservas/actions';
import { createProduto, receberVendaPendente, registrarMovimento, toggleProdutoStatus, updateProduto } from '@/app/admin/livraria/actions';
import {
  createConta, createCentroCusto, createMovimento, deleteMovimento,
  getCentroCustoById, getCentrosCusto, getContaById,
  getMovimentoById, getMovimentosFinanceiros, getPlanoContas,
  getBibliotecaFinanceiroConfig, getBibliotecaMultasPendentes, getLivrariaFinanceiroConfig,
  getBibliotecaAcquisitionsFinance, registerBibliotecaAcquisitionPayment,
  registrarPagamentoMultaBiblioteca, saveBibliotecaAcquisitionFinanceConfig, saveBibliotecaFinanceiroConfig, saveLivrariaFinanceiroConfig,
  getRelatorioFinanceiro, getSaldoMes, toggleContaStatus,
  toggleCentroCustoStatus, updateCentroCusto, updateConta, updateMovimento,
} from '@/app/admin/financeiro/actions';

describe('proteção de Server Actions de biblioteca e livraria', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireModuleAccess.mockRejectedValue(new Error('Access denied'));
  });

  it.each([
    ['criação de obra', () => createObra({ titulo: 'Livro QA' })],
    ['edição de obra', () => updateObra('book-id', { titulo: 'Livro QA' })],
    ['mudança de estado da obra', () => toggleObraStatus('book-id', false)],
    ['criação de exemplar', () => createExemplar({ obra_id: 'book-id', codigo: 'QA-1' })],
    ['edição de exemplar', () => updateExemplar('copy-id', { situacao: 'danificado' })],
    ['exclusão de exemplar', () => deleteExemplar('copy-id')],
    ['consulta das regras da Biblioteca', () => getBibliotecaConfiguracoes()],
    ['consulta dos periódicos', () => getSeriados()],
    ['criação de assinatura seriada', () => createSerialSubscription(new FormData())],
    ['geração de previsões seriadas', () => generateSerialIssues('subscription-id')],
    ['recebimento de fascículo seriado', () => receiveSerialIssue('issue-id', new FormData())],
    ['encerramento de assinatura seriada', () => closeSerialSubscription('subscription-id', new FormData())],
    ['cancelamento justificado de fascículo', () => cancelSerialIssue('issue-id', new FormData())],
    ['edição de assinatura seriada', () => updateSerialSubscription('subscription-id', new FormData())],
    ['consulta de associações da Biblioteca', () => getBibliotecaAssociacoes()],
    ['consulta do histórico de associação', () => getBibliotecaHistoricoAssociacao('association-id')],
    ['localização de pessoa pela carteirinha', () => resolveBibliotecaPessoaPorCarteirinha('GEEF-BIB-00000001')],
    ['consulta financeira agregada da Biblioteca', () => getBibliotecaRelatorioFinanceiro()],
    ['consulta agregada de inventários da Biblioteca', () => getBibliotecaRelatorioInventario()],
    ['consulta agregada de seriados da Biblioteca', () => getBibliotecaRelatorioSeriados()],
    ['consulta operacional agregada de aquisições da Biblioteca', () => getBibliotecaRelatorioAquisicoes()],
    ['consulta agregada de seriados da Biblioteca', () => getBibliotecaRelatorioSeriados()],
    ['consulta de tipos de associação', () => getBibliotecaTiposAssociacao()],
    ['criação de tipo de associação', () => createBibliotecaTipoAssociacao(new FormData())],
    ['ativação de tipo de associação', () => setBibliotecaTipoAssociacaoActive('type-id', true)],
    ['edição de vigência padrão por tipo', () => setBibliotecaTipoAssociacaoVigencia('type-id', new FormData())],
    ['edição da vigência padrão do tipo', () => setBibliotecaTipoAssociacaoVigencia('type-id', new FormData())],
    ['criação de associação', () => createBibliotecaAssociacao(new FormData())],
    ['edição de tipo de associação', () => updateBibliotecaAssociacaoTipo('association-id', new FormData())],
    ['edição de estado de associação', () => updateBibliotecaAssociacaoStatus('association-id', new FormData())],
    ['bloqueio de circulação de associação', () => updateBibliotecaAssociacaoCirculacao('association-id', new FormData())],
    ['renovação de associação', () => renewBibliotecaAssociacao('association-id', new FormData())],
    ['consulta dos relatórios da Biblioteca', () => getBibliotecaRelatorio()],
    ['registro de cotação de aquisição', () => registerAcquisitionQuote('order-id', new FormData())],
    ['relatório de aquisições', () => getAcquisitionReport()],
    ['configuração do mínimo de cotações', () => saveMinimumAcquisitionQuotes(new FormData())],
    ['seleção de cotação de aquisição', () => selectAcquisitionQuote('quote-id')],
    ['aprovação de aquisição', () => transitionAcquisitionOrder('order-id', 'aprovar')],
    ['consulta da tendência mensal', () => getBibliotecaRelatorioTendencia()],
    ['exportação completa de empréstimos da Biblioteca', () => getBibliotecaEmprestimosParaExportacao()],
    ['consulta de multas da Biblioteca', () => getBibliotecaMultas()],
    ['edição das regras da Biblioteca', () => saveBibliotecaConfiguracoes({ prazo_padrao_dias: 14, max_renovacoes: 1, exige_associacao_ativa: false, multa_atraso_dia: 0, multa_atraso_maxima: 0 })],
    ['consulta das regras de empréstimo', () => getBibliotecaLoanRules()],
    ['consulta detalhada da circulação', () => getBibliotecaCirculacaoLista({ status: 'atrasados' })],
    ['criação de empréstimo', () => createEmprestimo({ exemplar_id: 'copy-id', pessoa_id: 'person-id', prazo_devolucao: '2026-12-30' })],
    ['edição de empréstimo', () => updateEmprestimo('loan-id', { observacao: 'QA' })],
    ['devolução de empréstimo', () => devolverEmprestimo('loan-id')],
    ['devolução rápida por código', () => devolverEmprestimoPorCodigo('QA-1')],
    ['criação de reserva', () => createReserva({ pessoa_id: 'person-id', obra_id: 'book-id' })],
    ['cancelamento de reserva', () => cancelarReserva('reservation-id')],
    ['confirmação de reserva', () => confirmarReserva('reservation-id', 'copy-id')],
    ['criação de produto', () => createProduto({ titulo: 'Livro QA' })],
    ['edição de produto', () => updateProduto('product-id', { titulo: 'Livro QA' })],
    ['mudança de estado do produto', () => toggleProdutoStatus('product-id', false)],
    ['registro de movimento', () => registrarMovimento({ produto_id: 'product-id', tipo: 'venda', quantidade: 1 })],
    ['recebimento de venda pendente', () => receberVendaPendente('movement-id', 'pix')],
  ])('interrompe %s antes de acessar os dados', async (_name, action) => {
    await expect(action()).rejects.toThrow('Access denied');

    expect(createServiceRoleClient).not.toHaveBeenCalled();
    expect(createClient).not.toHaveBeenCalled();
  });

  it('rejeita código de exemplar com controles antes da consulta', async () => {
    requireModuleAccess.mockResolvedValue(undefined);
    const result = await devolverEmprestimoPorCodigo('QA-1\nQA-2');
    expect(result.success).toBe(false);
    expect(createServiceRoleClient).not.toHaveBeenCalled();
    expect(createClient).not.toHaveBeenCalled();
  });

  it('separa consulta e operação nos guards de server actions', async () => {
    requireModuleAccess.mockRejectedValueOnce(new Error('Access denied: pode_biblioteca_consultar required'));
    await expect(getBibliotecaConfiguracoes()).rejects.toThrow('pode_biblioteca_consultar');
    expect(requireModuleAccess).toHaveBeenLastCalledWith('pode_biblioteca_consultar', ['bibliotecario']);

    requireModuleAccess.mockRejectedValueOnce(new Error('Access denied: pode_biblioteca_operar required'));
    await expect(saveBibliotecaConfiguracoes({
      prazo_padrao_dias: 14,
      max_renovacoes: 1,
      exige_associacao_ativa: false,
      multa_atraso_dia: 0,
      multa_atraso_maxima: 0,
    })).rejects.toThrow('pode_biblioteca_operar');
    expect(requireModuleAccess).toHaveBeenLastCalledWith('pode_biblioteca_operar', ['bibliotecario']);
    expect(createServiceRoleClient).not.toHaveBeenCalled();
    expect(createClient).not.toHaveBeenCalled();
  });

  it('valida os limites dos lembretes antes de acessar o banco', async () => {
    requireModuleAccess.mockResolvedValue(undefined);
    await expect(saveBibliotecaConfiguracoes({
      prazo_padrao_dias: 14,
      max_renovacoes: 1,
      exige_associacao_ativa: false,
      multa_atraso_dia: 0,
      multa_atraso_maxima: 0,
      lembretes_email_ativos: true,
      lembrete_emprestimo_dias_antecedencia: 31,
      lembrete_associacao_dias_antecedencia: 7,
    })).rejects.toThrow('fora dos limites permitidos');
    expect(createClient).not.toHaveBeenCalled();
  });

  it('valida a carência da multa antes de acessar o banco', async () => {
    requireModuleAccess.mockResolvedValue(undefined);
    await expect(saveBibliotecaConfiguracoes({
      prazo_padrao_dias: 14,
      max_renovacoes: 1,
      exige_associacao_ativa: false,
      multa_atraso_dia: 2,
      multa_atraso_maxima: 0,
      multa_carencia_dias: 366,
    })).rejects.toThrow('fora dos limites permitidos');
    expect(createClient).not.toHaveBeenCalled();
  });

  it('salva somente os campos da aba enviada e preserva as demais configurações', async () => {
    requireModuleAccess.mockResolvedValue(undefined);
    const eq = vi.fn().mockResolvedValue({ error: null });
    const update = vi.fn(() => ({ eq }));
    createClient.mockResolvedValue({
      auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'qa-admin' } } }) },
      from: vi.fn(() => ({ update })),
    });

    await saveBibliotecaConfiguracoes({ multa_atraso_dia: 1.5, multa_atraso_maxima: 15, multa_carencia_dias: 2 });

    expect(update).toHaveBeenCalledWith(expect.objectContaining({
      multa_atraso_dia: 1.5,
      multa_atraso_maxima: 15,
      multa_carencia_dias: 2,
    }));
    expect(update.mock.calls[0][0]).not.toHaveProperty('prazo_padrao_dias');
    expect(update.mock.calls[0][0]).not.toHaveProperty('max_renovacoes');
    expect(update.mock.calls[0][0]).not.toHaveProperty('lembretes_email_ativos');
  });

  it('recusa um salvamento de configuração vazio antes de acessar o banco', async () => {
    requireModuleAccess.mockResolvedValue(undefined);
    await expect(saveBibliotecaConfiguracoes({})).rejects.toThrow('fora dos limites permitidos');
    expect(createClient).not.toHaveBeenCalled();
  });

  it('exige permissão específica para aprovar e permissão de operação para solicitar', async () => {
    requireModuleAccess.mockRejectedValueOnce(new Error('Access denied: pode_aprovar_aquisicoes_biblioteca required'));
    await expect(transitionAcquisitionOrder('order-id', 'aprovar')).rejects.toThrow('pode_aprovar_aquisicoes_biblioteca');
    expect(requireModuleAccess).toHaveBeenLastCalledWith('pode_aprovar_aquisicoes_biblioteca', ['administrador']);

    requireModuleAccess.mockRejectedValueOnce(new Error('Access denied: pode_biblioteca_operar required'));
    await expect(transitionAcquisitionOrder('order-id', 'solicitar')).rejects.toThrow('pode_biblioteca_operar');
    expect(requireModuleAccess).toHaveBeenLastCalledWith('pode_biblioteca_operar', ['administrador']);
    expect(createClient).not.toHaveBeenCalled();
  });

  it('preserva preços de cotação em centavos ao chamar o RPC protegido', async () => {
    requireModuleAccess.mockResolvedValue(undefined);
    const rpc = vi.fn().mockResolvedValue({ error: null });
    createClient.mockResolvedValue({ rpc });
    const formData = new FormData();
    formData.set('fornecedor_id', '11111111-1111-4111-8111-111111111111');
    formData.set('frete', '0.29');
    formData.set('preco_22222222-2222-4222-8222-222222222222', '0.29');

    await registerAcquisitionQuote('33333333-3333-4333-8333-333333333333', formData);

    expect(rpc).toHaveBeenCalledWith('biblioteca_pedido_aquisicao_registrar_cotacao', {
      p_pedido_id: '33333333-3333-4333-8333-333333333333',
      p_fornecedor_id: '11111111-1111-4111-8111-111111111111',
      p_validade: null,
      p_frete: 0.29,
      p_observacao: null,
      p_itens: [{ item_id: '22222222-2222-4222-8222-222222222222', preco_unitario: 0.29 }],
    });
  });

  it('rejeita mínimo de cotações ausente ou acima do limite antes de acessar o banco', async () => {
    requireModuleAccess.mockResolvedValue(undefined);
    await expect(saveMinimumAcquisitionQuotes(new FormData())).rejects.toThrow('O mínimo de cotações deve ser um número inteiro entre 0 e 100.');
    const formData = new FormData();
    formData.set('minimo_cotacoes_aquisicao', '101');
    await expect(saveMinimumAcquisitionQuotes(formData)).rejects.toThrow('O mínimo de cotações deve ser um número inteiro entre 0 e 100.');
    expect(createClient).not.toHaveBeenCalled();
  });

  it('recusa datas e situações inválidas no relatório antes de consultar o banco', async () => {
    requireModuleAccess.mockResolvedValue(undefined);
    await expect(getAcquisitionReport({ from: '2026-02-30' })).rejects.toThrow('Informe datas válidas para o relatório.');
    await expect(getAcquisitionReport({ status: 'desconhecido' })).rejects.toThrow('Situação de pedido inválida.');
    await expect(getAcquisitionReport({ from: '2026-12-23', to: '2026-12-22' })).rejects.toThrow('A data inicial deve ser anterior à data final.');
    expect(createClient).not.toHaveBeenCalled();
  });

  it('salva o mínimo de cotações por RPC após validar acesso e faixa', async () => {
    requireModuleAccess.mockResolvedValue(undefined);
    const rpc = vi.fn().mockResolvedValue({ data: 2, error: null });
    createClient.mockResolvedValue({ rpc });
    const formData = new FormData();
    formData.set('minimo_cotacoes_aquisicao', '2');

    await saveMinimumAcquisitionQuotes(formData);

    expect(requireModuleAccess).toHaveBeenCalledWith('pode_biblioteca_operar', ['bibliotecario']);
    expect(rpc).toHaveBeenCalledWith('biblioteca_definir_minimo_cotacoes_aquisicao', { p_minimo: 2 });
  });

  it('recusa limite de empréstimos simultâneos fora da faixa configurável', async () => {
    requireModuleAccess.mockResolvedValue(undefined);

    await expect(saveBibliotecaConfiguracoes({
      prazo_padrao_dias: 14,
      max_renovacoes: 1,
      limite_emprestimos_pessoa: 101,
      exige_associacao_ativa: false,
      multa_atraso_dia: 0,
      multa_atraso_maxima: 0,
    })).rejects.toThrow('Uma regra de circulação está fora dos limites permitidos.');
    expect(createClient).not.toHaveBeenCalled();
  });

  it('exporta empréstimos em todas as páginas, acima do limite de 1.000 linhas', async () => {
    requireModuleAccess.mockResolvedValue(undefined);
    const range = vi.fn()
      .mockResolvedValueOnce({ data: Array.from({ length: 1000 }, (_, i) => ({ prazo_devolucao: `2026-12-${String((i % 28) + 1).padStart(2, '0')}` })), error: null })
      .mockResolvedValueOnce({ data: [{ prazo_devolucao: '2026-12-31' }], error: null });
    const query = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      range,
    };
    createServiceRoleClient.mockReturnValue({ from: vi.fn().mockReturnValue(query) });

    const loans = await getBibliotecaEmprestimosParaExportacao();

    expect(loans).toHaveLength(1001);
    expect(range).toHaveBeenNthCalledWith(1, 0, 999);
    expect(range).toHaveBeenNthCalledWith(2, 1000, 1999);
    expect(requireModuleAccess).toHaveBeenCalledWith('pode_biblioteca_consultar', ['bibliotecario']);
  });

  it('rejeita dados editoriais inválidos antes de alterar uma obra', async () => {
    requireModuleAccess.mockResolvedValue(undefined);

    await expect(createObra({ titulo: 'Obra QA', ano_publicacao: 999 })).resolves.toBeNull();
    await expect(updateObra('work-id', { titulo: 'Obra QA', ano_publicacao: 2201 })).resolves.toEqual({ success: false });
    await expect(updateObra('work-id', { edicao: 'E'.repeat(81) })).resolves.toEqual({ success: false });
    await expect(updateObra('work-id', { descricao_fisica: 'D'.repeat(241) })).resolves.toEqual({ success: false });
    expect(createClient).not.toHaveBeenCalled();
  });

  it.each([
    ['consulta do plano de contas', () => getPlanoContas()],
    ['consulta de conta', () => getContaById('account-id')],
    ['gravação de conta', () => createConta({ codigo: '1', nome: 'QA', tipo: 'receita' })],
    ['edição de conta', () => updateConta('account-id', { nome: 'QA' })],
    ['consulta de centros de custo', () => getCentrosCusto()],
    ['consulta de centro de custo', () => getCentroCustoById('cost-center-id')],
    ['criação de centro de custo', () => createCentroCusto({ nome: 'QA' })],
    ['edição de centro de custo', () => updateCentroCusto('cost-center-id', { nome: 'QA' })],
    ['alteração de centro de custo', () => toggleCentroCustoStatus('cost-center-id', false)],
    ['consulta de movimentos', () => getMovimentosFinanceiros()],
    ['consulta de movimento', () => getMovimentoById('movement-id')],
    ['relatório financeiro', () => getRelatorioFinanceiro(12, 2026)],
    ['saldo financeiro', () => getSaldoMes(12, 2026)],
    ['criação de movimento', () => createMovimento({ tipo: 'entrada', conta_id: 'account-id', categoria: 'QA', descricao: 'QA', valor: 1, data: '2026-12-21' })],
    ['edição de movimento', () => updateMovimento('movement-id', { descricao: 'QA' })],
    ['exclusão de movimento', () => deleteMovimento('movement-id')],
    ['mudança de estado de conta', () => toggleContaStatus('account-id', true)],
    ['consulta de integração contábil da Livraria', () => getLivrariaFinanceiroConfig()],
    ['alteração de integração contábil da Livraria', () => saveLivrariaFinanceiroConfig('account-id')],
    ['consulta da integração contábil da Biblioteca', () => getBibliotecaFinanceiroConfig()],
    ['alteração da integração contábil da Biblioteca', () => saveBibliotecaFinanceiroConfig('account-id')],
    ['consulta de pagamentos de aquisições da Biblioteca', () => getBibliotecaAcquisitionsFinance()],
    ['configuração das despesas de aquisições da Biblioteca', () => saveBibliotecaAcquisitionFinanceConfig('account-id')],
    ['registro de pagamento de aquisição da Biblioteca', () => registerBibliotecaAcquisitionPayment(new FormData())],
    ['consulta de multas pendentes', () => getBibliotecaMultasPendentes()],
    ['recebimento de multa da Biblioteca', () => registrarPagamentoMultaBiblioteca('fine-id', '12.00', 'pix', '34d4e3d6-33b7-4ec5-aadd-499417c878a1')],
  ])('protege %s com o escopo financeiro', async (_name, action) => {
    await expect(action()).rejects.toThrow('Access denied');
    expect(requireModuleAccess).toHaveBeenCalledWith('pode_financeiro', ['financeiro']);
    expect(createClient).not.toHaveBeenCalled();
  });

  it.each([
    {
      name: 'multas',
      action: () => saveBibliotecaFinanceiroConfig('revenue-account-id', 'cost-center-id'),
      rpcName: 'finance_configure_biblioteca_multas',
      args: { p_conta_receita_id: 'revenue-account-id', p_centro_custo_id: 'cost-center-id' },
    },
    {
      name: 'aquisições',
      action: () => saveBibliotecaAcquisitionFinanceConfig('expense-account-id', 'acquisition-center-id'),
      rpcName: 'finance_configure_biblioteca_aquisicoes',
      args: { p_conta_despesa_id: 'expense-account-id', p_centro_custo_id: 'acquisition-center-id' },
    },
  ])('grava a configuração financeira de $name pela RPC própria após autorização', async ({ action, rpcName, args }) => {
    const rpc = vi.fn().mockResolvedValue({ data: true, error: null });
    requireModuleAccess.mockResolvedValue(undefined);
    createClient.mockResolvedValue({ rpc });

    await expect(action()).resolves.toBeUndefined();

    expect(requireModuleAccess).toHaveBeenCalledWith('pode_financeiro', ['financeiro']);
    expect(rpc).toHaveBeenCalledWith(rpcName, args);
  });

  it('recusa parcela inválida antes de criar cliente do banco', async () => {
    requireModuleAccess.mockResolvedValue(undefined);
    await expect(registrarPagamentoMultaBiblioteca(
      'fine-id', '0', 'pix', '34d4e3d6-33b7-4ec5-aadd-499417c878a1',
    )).resolves.toEqual({ success: false });
    expect(createClient).not.toHaveBeenCalled();
  });

  it('preserva centavos decimais válidos ao registrar parcela', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: true, error: null });
    createClient.mockResolvedValue({ rpc });
    requireModuleAccess.mockResolvedValue(undefined);
    await expect(registrarPagamentoMultaBiblioteca(
      'fine-id', '1,15', 'pix', '34d4e3d6-33b7-4ec5-aadd-499417c878a1',
    )).resolves.toEqual({ success: true });
    expect(rpc).toHaveBeenCalledWith('biblioteca_registrar_pagamento_parcial_multa', expect.objectContaining({ p_valor: 1.15 }));
  });

  it('valida pagamentos de aquisição antes de chamar o RPC financeiro', async () => {
    requireModuleAccess.mockResolvedValue(undefined);
    const formData = new FormData();
    formData.set('pedido_id', '11111111-1111-4111-8111-111111111111');
    formData.set('valor', '1,25');
    formData.set('data_pagamento', '2026-02-30');
    formData.set('forma_pagamento', 'pix');
    formData.set('chave_idempotencia', '22222222-2222-4222-8222-222222222222');

    await expect(registerBibliotecaAcquisitionPayment(formData)).rejects.toThrow('Preencha os dados do pagamento corretamente.');
    expect(createClient).not.toHaveBeenCalled();
  });

  it('registra pagamento de aquisição no escopo financeiro com centavos preservados', async () => {
    requireModuleAccess.mockResolvedValue(undefined);
    const rpc = vi.fn().mockResolvedValue({ data: 'payment-id', error: null });
    createClient.mockResolvedValue({ rpc });
    const formData = new FormData();
    formData.set('pedido_id', '11111111-1111-4111-8111-111111111111');
    formData.set('valor', '1,25');
    formData.set('data_pagamento', '2026-12-22');
    formData.set('forma_pagamento', 'pix');
    formData.set('chave_idempotencia', '22222222-2222-4222-8222-222222222222');

    await registerBibliotecaAcquisitionPayment(formData);

    expect(requireModuleAccess).toHaveBeenCalledWith('pode_financeiro', ['financeiro']);
    expect(rpc).toHaveBeenCalledWith('biblioteca_registrar_pagamento_aquisicao', expect.objectContaining({
      p_pedido_id: '11111111-1111-4111-8111-111111111111',
      p_valor: 1.25,
      p_data_pagamento: '2026-12-22',
      p_chave_idempotencia: '22222222-2222-4222-8222-222222222222',
    }));
  });
});
