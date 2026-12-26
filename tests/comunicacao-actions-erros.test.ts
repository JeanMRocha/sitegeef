import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
  insert: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
  list: vi.fn(),
  get: vi.fn(),
  pessoas: vi.fn(),
}));

vi.mock('@/lib/supabase/server', () => ({ createClient: mocks.createClient }));
vi.mock('@/lib/publicacoes-repository', () => ({
  insertPublicacao: mocks.insert,
  updatePublicacaoRecord: mocks.update,
  deletePublicacaoRecord: mocks.remove,
  listPublicacoes: mocks.list,
  getPublicacao: mocks.get,
  listPessoasDisponiveis: mocks.pessoas,
}));

import {
  createPublicacao,
  deletePublicacao,
  updatePublicacao,
} from '@/app/admin/comunicacao/actions';
import { mapearErroPublicacao } from '@/lib/publicacoes-resultado';

const entrada = {
  titulo: 'Título digitado',
  tipo: 'noticia',
  conteudo: 'Conteúdo digitado',
  autor_id: 'autor-qa',
};

describe('ações de publicação — erros claros e auditáveis', () => {
  let consoleError: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.createClient.mockResolvedValue({});
    consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    consoleError.mockRestore();
  });

  function ultimoLog() {
    expect(consoleError).toHaveBeenCalledTimes(1);
    const linha = consoleError.mock.calls[0][0] as string;
    return { linha, registro: JSON.parse(linha) };
  }

  it('insert negado por RLS (42501) vira permissão negada, sem vazar detalhe interno', async () => {
    mocks.insert.mockResolvedValue({
      data: null,
      error: {
        code: '42501',
        message: 'new row violates row-level security policy for table "publicacoes"',
        details: 'Failing row contains (titulo, autor_id).',
        hint: 'policy interna',
      },
    });

    const result = await createPublicacao(entrada);

    expect(result.success).toBe(false);
    if (result.success) throw new Error('esperava falha');
    expect(result.error.code).toBe('permissao_negada');
    expect(result.error.message).toMatch(/permissão para criar publicações/);
    expect(result.error.message).not.toMatch(/row-level|publicacoes"|policy|Failing row/);

    const { linha, registro } = ultimoLog();
    expect(registro).toEqual(
      expect.objectContaining({
        event: 'publicacoes_erro',
        operacao: 'criar',
        categoria: 'permissao_negada',
        codigo_supabase: '42501',
      }),
    );
    // Log sem PII/conteúdo digitado.
    expect(linha).not.toContain(entrada.titulo);
    expect(linha).not.toContain(entrada.conteudo);
    expect(linha).not.toContain(entrada.autor_id);
  });

  it('insert com sucesso continua retornando o id criado', async () => {
    mocks.insert.mockResolvedValue({ data: { id: 'qa-id' }, error: null });

    await expect(createPublicacao(entrada)).resolves.toEqual({
      success: true,
      data: { id: 'qa-id' },
    });
    expect(consoleError).not.toHaveBeenCalled();
  });

  it('título ou autor vazios são validação, sem chamar o banco', async () => {
    const semTitulo = await createPublicacao({ ...entrada, titulo: '   ' });
    expect(semTitulo.success).toBe(false);
    if (!semTitulo.success) {
      expect(semTitulo.error.code).toBe('validacao');
      expect(semTitulo.error.message).toMatch(/título/);
    }

    const semAutor = await createPublicacao({ ...entrada, autor_id: '' });
    expect(semAutor.success).toBe(false);
    if (!semAutor.success) {
      expect(semAutor.error.code).toBe('validacao');
      expect(semAutor.error.message).toMatch(/autor/);
    }

    expect(mocks.insert).not.toHaveBeenCalled();
  });

  it('autor inexistente (23503) pede selecionar um autor válido', async () => {
    mocks.insert.mockResolvedValue({
      data: null,
      error: {
        code: '23503',
        message: 'insert or update on table "publicacoes" violates foreign key constraint',
        details: 'Key (autor_id)=(autor-qa) is not present in table "pessoas".',
      },
    });

    const result = await createPublicacao(entrada);

    expect(result.success).toBe(false);
    if (result.success) throw new Error('esperava falha');
    expect(result.error.code).toBe('autor_nao_encontrado');
    expect(result.error.message).not.toMatch(/foreign key|autor-qa|pessoas/);
  });

  it('falha de conexão e erro desconhecido têm mensagens próprias, sem detalhe interno', async () => {
    mocks.insert.mockResolvedValue({
      data: null,
      error: { code: '', message: 'TypeError: fetch failed' },
    });
    const conexao = await createPublicacao(entrada);
    expect(conexao.success).toBe(false);
    if (!conexao.success) {
      expect(conexao.error.code).toBe('conexao');
      expect(conexao.error.message).not.toMatch(/fetch failed/);
    }

    mocks.insert.mockResolvedValue({
      data: null,
      error: { code: '42P01', message: 'relation "public.publicacoes" does not exist' },
    });
    const inesperado = await createPublicacao(entrada);
    expect(inesperado.success).toBe(false);
    if (!inesperado.success) {
      expect(inesperado.error.code).toBe('erro_inesperado');
      expect(inesperado.error.message).toMatch(/erro inesperado ao criar/);
      expect(inesperado.error.message).not.toMatch(/relation|42P01/);
    }
  });

  it('atualizar com sucesso continua igual; 0 linhas não finge sucesso', async () => {
    mocks.update.mockResolvedValue({ data: [{ id: 'qa-id' }], error: null });
    await expect(updatePublicacao('qa-id', { status: 'publicado' })).resolves.toEqual({
      success: true,
      data: undefined,
    });

    mocks.update.mockResolvedValue({ data: [], error: null });
    const semRegistro = await updatePublicacao('qa-id', { titulo: 'Novo' });
    expect(semRegistro.success).toBe(false);
    if (!semRegistro.success) {
      expect(semRegistro.error.code).toBe('nao_encontrada_ou_sem_permissao');
      expect(semRegistro.error.message).toMatch(/não foi encontrada ou você não tem permissão/);
    }
  });

  it('status inválido é validação, sem chamar o banco', async () => {
    const result = await updatePublicacao('qa-id', { status: 'arquivado' });

    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.code).toBe('validacao');
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it('excluir negado e excluir inexistente não fingem sucesso', async () => {
    mocks.remove.mockResolvedValue({
      data: null,
      error: { code: '42501', message: 'permission denied for table publicacoes' },
    });
    const negado = await deletePublicacao('qa-id');
    expect(negado.success).toBe(false);
    if (!negado.success) {
      expect(negado.error.code).toBe('permissao_negada');
      expect(negado.error.message).toMatch(/permissão para excluir/);
      expect(negado.error.message).not.toMatch(/permission denied/);
    }

    mocks.remove.mockResolvedValue({ data: [], error: null });
    const inexistente = await deletePublicacao('qa-id');
    expect(inexistente.success).toBe(false);
    if (!inexistente.success) {
      expect(inexistente.error.code).toBe('nao_encontrada_ou_sem_permissao');
    }
  });

  it('mapeamento cobre sessão expirada e validação do banco', () => {
    expect(mapearErroPublicacao('criar', { code: 'PGRST301' }).error.code).toBe(
      'sessao_expirada',
    );
    expect(mapearErroPublicacao('criar', { code: '23502' }).error.code).toBe('validacao');
    expect(mapearErroPublicacao('atualizar', { code: '22P02' }).error.code).toBe('validacao');
    expect(mapearErroPublicacao('excluir', { code: '23505' }).error.code).toBe('conflito');
  });
});
