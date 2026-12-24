import Link from 'next/link';
import { cadastrarTarefeiro, getOpcoesCadastroTarefeiro } from './actions';

export const metadata = {
  title: 'Cadastro de Tarefeiro | GEEF',
  description: 'Autocadastro de trabalhadores e tarefeiros do GEEF.',
};

export default async function CadastroTarefeiroPage() {
  const { departamentos, funcoes } = await getOpcoesCadastroTarefeiro();

  return (
    <main className="login-page">
      <div className="login-modal" style={{ maxWidth: '640px' }}>
        <div className="login-modal-head">
          <div>
            <p className="eyebrow">GEEF • Tarefeiros</p>
            <h1>Cadastro de Tarefeiro</h1>
            <p className="login-modal-lead">
              Crie sua conta, indique as funções em que deseja colaborar e sua disponibilidade. A habilitação final é feita pela coordenação de cada departamento.
            </p>
          </div>
          <Link href="/login" className="login-close-link" aria-label="Voltar ao login">
            ×
          </Link>
        </div>

        <div className="login-form-container">
          <form action={cadastrarTarefeiro} className="login-form">
            <div className="form-group">
              <label htmlFor="nome">Nome completo</label>
              <input id="nome" name="nome" type="text" required minLength={3} placeholder="Seu nome completo" />
            </div>

            <div className="form-group">
              <label htmlFor="email">E-mail</label>
              <input id="email" name="email" type="email" required placeholder="voce@exemplo.com" />
            </div>

            <div className="form-group">
              <label htmlFor="password">Senha</label>
              <input
                id="password"
                name="password"
                type="password"
                required
                minLength={8}
                placeholder="Mínimo 8 caracteres"
              />
            </div>

            <div className="form-group">
              <label htmlFor="departamento_id">Departamento de interesse (opcional)</label>
              <select id="departamento_id" name="departamento_id" defaultValue="">
                <option value="">Selecionar depois</option>
                {departamentos.map((dept) => (
                  <option key={dept.id} value={dept.id}>
                    {dept.nome}
                    {dept.codigo_feb ? ` (${dept.codigo_feb})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="disponibilidade">Dias e horários disponíveis (opcional)</label>
              <input
                id="disponibilidade"
                name="disponibilidade"
                type="text"
                placeholder="Ex.: Quintas 18h30–20h30, Terças 19h30"
              />
            </div>

            {funcoes.length > 0 && (
              <div className="form-group">
                <label>Atividades / Funções de interesse (opcional)</label>
                <div className="lgpd-consent-stack" style={{ maxHeight: '14rem', overflowY: 'auto' }}>
                  {funcoes.map((funcao) => (
                    <label key={funcao.id} className="lgpd-consent-check">
                      <input type="checkbox" name="funcao_ids" value={funcao.id} />
                      <span>
                        <strong>{funcao.nome}</strong>
                        {funcao.descricao ? <small style={{ display: 'block' }}>{funcao.descricao}</small> : null}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            <label className="lgpd-consent-check">
              <input type="checkbox" name="aceite_conduta" required />
              <span>
                Declaro ciência da <Link href="/privacidade">Política de Privacidade (LGPD)</Link> e das normas de conduta e voluntariado do GEEF.
              </span>
            </label>

            <button type="submit" className="button button-primary login-submit">
              Criar conta de tarefeiro
            </button>
          </form>
        </div>

        <div className="login-footer">
          <p>
            Já possui conta? <Link href="/login">Entrar no GEEF</Link>
          </p>
        </div>
      </div>
    </main>
  );
}
