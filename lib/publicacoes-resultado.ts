/**
 * Resultado estruturado das ações de publicações (Comunicação).
 *
 * Regras desta camada:
 * - A mensagem exibida ao usuário é sempre um texto nosso, mapeado a partir
 *   do código do erro. A mensagem/detalhe/hint originais do Supabase/Postgres
 *   nunca são devolvidos para a tela (podem expor nomes de tabelas, policies
 *   e valores de chaves).
 * - O log do servidor é estruturado (uma linha JSON) e contém apenas
 *   operação, categoria, código do Supabase, status HTTP quando houver e,
 *   no máximo, o id da publicação. Nunca título, conteúdo, autor ou qualquer
 *   outro dado digitado.
 */

export type PublicacaoOperacao =
  | 'criar'
  | 'atualizar'
  | 'excluir'
  | 'listar'
  | 'obter'
  | 'listar_autores';

export type PublicacaoErroCodigo =
  | 'permissao_negada'
  | 'sessao_expirada'
  | 'validacao'
  | 'autor_nao_encontrado'
  | 'nao_encontrada_ou_sem_permissao'
  | 'conflito'
  | 'conexao'
  | 'erro_inesperado';

export type PublicacaoActionError = {
  code: PublicacaoErroCodigo;
  message: string;
};

export type PublicacaoMutationResult<TData = undefined> =
  | { success: true; data: TData }
  | { success: false; error: PublicacaoActionError };

/** Valores do formulário devolvidos em caso de erro, para não perder o digitado. */
export type PublicacaoFormValues = {
  titulo: string;
  tipo: string;
  conteudo: string;
  autor_id: string;
  status: string;
};

export type PublicacaoFormState = {
  error: PublicacaoActionError | null;
  values: PublicacaoFormValues;
};

const VERBO: Record<string, string> = {
  criar: 'criar',
  atualizar: 'salvar',
  excluir: 'excluir',
};

/** Sufixo só faz sentido quando há texto digitado na tela (criar/editar). */
function sufixoTextoPreservado(operacao: PublicacaoOperacao) {
  return operacao === 'criar' || operacao === 'atualizar'
    ? ' O texto digitado continua nesta tela.'
    : '';
}

export function mensagemErroInesperado(operacao: PublicacaoOperacao): string {
  const verbo = VERBO[operacao] ?? 'concluir a operação com';
  return (
    `Aconteceu um erro inesperado ao ${verbo} a publicação. ` +
    'Tente novamente; se continuar, avise a equipe informando o horário da tentativa.' +
    sufixoTextoPreservado(operacao)
  );
}

export function erroValidacao(message: string): PublicacaoActionError {
  return { code: 'validacao', message };
}

export function erroNaoEncontradaOuSemPermissao(
  operacao: 'atualizar' | 'excluir',
): PublicacaoActionError {
  const acao = operacao === 'excluir' ? 'excluí-la' : 'alterá-la';
  return {
    code: 'nao_encontrada_ou_sem_permissao',
    message:
      `A publicação não foi encontrada ou você não tem permissão para ${acao}. ` +
      'Recarregue a lista de publicações para conferir.' +
      sufixoTextoPreservado(operacao),
  };
}

type ErroSupabaseLike = {
  code?: unknown;
  message?: unknown;
  status?: unknown;
  name?: unknown;
};

function codigoSupabase(error: unknown): string | null {
  if (!error || typeof error !== 'object') return null;
  const code = (error as ErroSupabaseLike).code;
  return typeof code === 'string' && code.length > 0 ? code : null;
}

function statusHttp(error: unknown): number | null {
  if (!error || typeof error !== 'object') return null;
  const status = (error as ErroSupabaseLike).status;
  return typeof status === 'number' && Number.isFinite(status) ? status : null;
}

function pareceFalhaDeConexao(error: unknown): boolean {
  const status = statusHttp(error);
  if (status !== null && status >= 502 && status <= 504) return true;
  if (!error || typeof error !== 'object') return false;
  // A mensagem original é usada só para classificar internamente;
  // ela nunca é exibida ao usuário nem gravada no log.
  const texto = `${String((error as ErroSupabaseLike).name ?? '')} ${String(
    (error as ErroSupabaseLike).message ?? '',
  )}`;
  return /fetch failed|failed to fetch|network|econnreset|econnrefused|etimedout|enotfound|socket/i.test(
    texto,
  );
}

export type PublicacaoErroMapeado = {
  error: PublicacaoActionError;
  codigoSupabase: string | null;
  status: number | null;
};

/**
 * Mapeia o erro real que o insert/update/delete em `publicacoes` pode receber.
 * Schema de referência: supabase/migrations/20260515_geef_erp.sql:645-654
 * (titulo NOT NULL, autor_id FK para pessoas, demais colunas texto) e
 * supabase/migrations/20261225140000_historico_funcoes_aniversariantes_noticias.sql:148-158
 * (RLS ligada, só policies/grant de SELECT — escrita negada retorna 42501).
 */
export function mapearErroPublicacao(
  operacao: PublicacaoOperacao,
  error: unknown,
): PublicacaoErroMapeado {
  const codigo = codigoSupabase(error);
  const status = statusHttp(error);
  const verbo = VERBO[operacao] ?? 'salvar';
  const preservado = sufixoTextoPreservado(operacao);

  const montar = (code: PublicacaoErroCodigo, message: string): PublicacaoErroMapeado => ({
    error: { code, message },
    codigoSupabase: codigo,
    status,
  });

  switch (codigo) {
    // 42501 = insufficient_privilege: sem grant ou policy de escrita (RLS).
    case '42501':
      return montar(
        'permissao_negada',
        `Você não tem permissão para ${verbo} publicações. ` +
          'Peça a um administrador para verificar se o seu acesso tem a permissão de publicação.' +
          preservado,
      );
    // PGRST301 = JWT expirado no PostgREST.
    case 'PGRST301':
      return montar(
        'sessao_expirada',
        'Sua sessão expirou. Abra o login em outra aba, entre novamente e tente de novo.' +
          preservado,
      );
    // 23503 = foreign_key_violation. A única FK da tabela é autor_id -> pessoas.
    case '23503':
      if (operacao === 'criar') {
        return montar(
          'autor_nao_encontrado',
          'O autor selecionado não foi encontrado. Selecione um autor válido e tente novamente.' +
            preservado,
        );
      }
      return montar(
        'validacao',
        'Confira os campos preenchidos: algum valor não foi aceito. Corrija e tente novamente.' +
          preservado,
      );
    // 23502 = not_null_violation (titulo), 23514 = check_violation,
    // 22P02 = invalid_text_representation (ex.: uuid inválido).
    case '23502':
    case '23514':
    case '22P02':
      return montar(
        'validacao',
        'Confira os campos preenchidos: algum valor não foi aceito. Corrija e tente novamente.' +
          preservado,
      );
    // 23505 = unique_violation (hoje só a PK; mantido por segurança).
    case '23505':
      return montar(
        'conflito',
        'Já existe um registro com esses dados. Recarregue a página e confira antes de tentar de novo.' +
          preservado,
      );
    default:
      break;
  }

  if (pareceFalhaDeConexao(error)) {
    return montar(
      'conexao',
      'Não foi possível falar com o servidor agora. Confira a conexão e tente novamente.' +
        preservado,
    );
  }

  // Inclui 42P01/42703/PGRST204/PGRST205 (schema divergente) e qualquer
  // código desconhecido: nada do detalhe interno vai para a tela.
  return montar('erro_inesperado', mensagemErroInesperado(operacao));
}

/**
 * Log estruturado de servidor (uma linha JSON no stderr do processo).
 * Contexto seguro apenas: sem título, conteúdo, autor, e-mail ou payload.
 */
export function registrarErroPublicacao(entrada: {
  operacao: PublicacaoOperacao;
  categoria: PublicacaoErroCodigo;
  codigoSupabase?: string | null;
  status?: number | null;
  publicacaoId?: string | null;
}) {
  console.error(
    JSON.stringify({
      event: 'publicacoes_erro',
      operacao: entrada.operacao,
      categoria: entrada.categoria,
      codigo_supabase: entrada.codigoSupabase ?? null,
      status: entrada.status ?? null,
      publicacao_id: entrada.publicacaoId ?? null,
      timestamp: new Date().toISOString(),
    }),
  );
}
