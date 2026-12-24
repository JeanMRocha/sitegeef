import Link from 'next/link';
import { cadastrarTarefeiro, getDepartamentosAtivosParaCadastro } from './actions';

export const metadata = {
  title: 'Cadastro de Tarefeiro | GEEF',
  description: 'Autocadastro de trabalhadores e tarefeiros do GEEF.',
};

export default async function CadastroTarefeiroPage() {
  const departamentos = await getDepartamentosAtivosParaCadastro();

  return (
    <main className="login-page">
      <div className="login-modal">
        <div className="login-modal-head">
          <div>
            <p className="eyebrow">GEEF • Tarefeiros</p>
            <h1>Cadastro de Tarefeiro</h1>
            <p className="login-modal-lead">
              Crie sua conta para receber e acompanhar tarefas atribuídas pela Presidência e departamentos.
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
