import type { Metadata } from 'next';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';

export const metadata: Metadata = {
  title: 'Estatuto e Regras | GEEF',
  description: 'Estatuto, critérios objetivos para ingresso como tarefeiro e regimentos internos dos departamentos do GEEF.',
};

type RegrasRow = {
  meses_minimos_frequentador: number;
  estudos_minimos_periodo: number;
  periodo_estudos_meses: number;
  prazo_sindicancia_dias: number;
  dia_estudo_referencia: string;
  resumo_estatuto: string;
};

type NormaRow = {
  id: string;
  titulo: string;
  versao: string;
  data_aprovacao?: string | null;
  conteudo: string;
  departamentos?: { nome?: string | null; codigo_feb?: string | null } | Array<{ nome?: string | null; codigo_feb?: string | null }> | null;
};

type FuncaoEspecialRow = {
  id: string;
  nome: string;
  descricao?: string | null;
  regra_rotina_especial?: string | null;
};

export default async function EstatutoERegrasPage() {
  const supabase = await createClient();

  const [regrasRes, normasRes, especiaisRes] = await Promise.all([
    supabase.from('geef_regras_tarefeiro').select('*').eq('id', true).maybeSingle(),
    supabase
      .from('departamento_normas')
      .select('id, titulo, versao, data_aprovacao, conteudo, departamentos(nome, codigo_feb)')
      .eq('ativo', true)
      .order('titulo'),
    supabase
      .from('funcoes')
      .select('id, nome, descricao, regra_rotina_especial')
      .eq('ativo', true)
      .eq('rotina_especial', true)
      .order('nome'),
  ]);

  const regras = regrasRes.data as RegrasRow | null;
  const normas = (normasRes.data ?? []) as NormaRow[];
  const especiais = (especiaisRes.data ?? []) as FuncaoEspecialRow[];

  return (
    <main className="content-page">
      <section className="content-hero">
        <div className="content-hero-body">
          <div className="content-copy">
            <div className="content-copy-heading">
              <h1>Estatuto e Regras</h1>
              <Link className="content-hero-action" href="/minha-area#quer-ser-tarefeiro">
                Ir para Minha Área <span aria-hidden="true">→</span>
              </Link>
            </div>
            <div className="content-copy-body">
              <p className="content-summary">
                Transparência institucional: as mesmas regras e critérios objetivos valem para todas as pessoas que participam ou desejam ingressar como tarefeiros no GEEF.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="content-grid" aria-label="Estatuto e critérios objetivos">
        <article className="content-card">
          <h2>Princípios do Estatuto</h2>
          <p>
            {regras?.resumo_estatuto
              ?? 'O ingresso e a permanência como tarefeiro seguem critérios objetivos definidos pela Diretoria e pelo Estatuto do GEEF, aplicados igualmente a todos.'}
          </p>
        </article>

        <article className="content-card">
          <h2>Estrutura Estatutária de Referência (FEB — Organização Religiosa)</h2>
          <ul>
            <li>
              <strong>Natureza e gratuidade:</strong> organização religiosa sem fins lucrativos (Lei 10.825/2003), com cargos de direção exercidos gratuitamente e escrituração regular de receitas e despesas.
            </li>
            <li>
              <strong>Frequentador / Colaborador vs. Tarefeiro / Associado:</strong> frequentadores e colaboradores acessam biblioteca, reuniões e estudos; a admissão ao quadro efetivo de tarefeiros/associados passa pela Presidência e referendo da Diretoria em reunião ordinária.
            </li>
            <li>
              <strong>Entrada e saída transparentes:</strong> desligamento voluntário mediante requerimento à Presidência; decisões fundamentadas em normas públicas garantem direito de reconsideração em até 30 dias.
            </li>
            <li>
              <strong>Órgãos de governança:</strong> Assembleia Geral, Diretoria (Presidente, Vice-Presidente, Secretário e Tesoureiro) e Conselho Fiscal.
            </li>
          </ul>
          <p className="text-sm-muted">
            Nota: este resumo tem caráter de referência institucional; o Estatuto oficial registrado do GEEF prevalece em qualquer divergência.
          </p>
        </article>

        <article className="content-card">
          <h2>Critérios para Tornar-se Tarefeiro</h2>
          <ul>
            <li>
              <strong>Tempo mínimo como frequentador cadastrado:</strong>{' '}
              {regras?.meses_minimos_frequentador ?? 0} mês(es)
              {(regras?.meses_minimos_frequentador ?? 0) === 0 ? ' (a definir pela Diretoria)' : ''}.
            </li>
            <li>
              <strong>Participação nos estudos ({regras?.dia_estudo_referencia ?? 'Terça-feira'}):</strong>{' '}
              mínimo de {regras?.estudos_minimos_periodo ?? 0} presença(s) nos últimos{' '}
              {regras?.periodo_estudos_meses ?? 6} mês(es)
              {(regras?.estudos_minimos_periodo ?? 0) === 0 ? ' (a definir pela Diretoria)' : ''}.
            </li>
            <li>
              <strong>Prazo de sindicância e reunião de diretoria:</strong>{' '}
              até {regras?.prazo_sindicancia_dias ?? 60} dias após o envio pela Minha Área.
            </li>
            <li>
              <strong>Devolutiva obrigatória:</strong> em caso de negativa, o sistema registra um bilhete com o motivo objetivo e as regras aplicadas.
            </li>
          </ul>
        </article>

        {especiais.length > 0 && (
          <article className="content-card">
            <h2>Funções com Rotina Especial</h2>
            <ul>
              {especiais.map((funcao) => (
                <li key={funcao.id}>
                  <strong>{funcao.nome}:</strong> {funcao.regra_rotina_especial || funcao.descricao}
                </li>
              ))}
            </ul>
          </article>
        )}

        {normas.map((norma) => {
          const dept = Array.isArray(norma.departamentos) ? norma.departamentos[0] : norma.departamentos;
          return (
            <article key={norma.id} className="content-card">
              <p className="eyebrow">
                {dept?.nome ?? 'Departamento'} · v{norma.versao}
                {norma.data_aprovacao
                  ? ` · Aprovado em ${new Date(`${norma.data_aprovacao}T00:00:00`).toLocaleDateString('pt-BR')}`
                  : ''}
              </p>
              <h2>{norma.titulo}</h2>
              <p>{norma.conteudo}</p>
            </article>
          );
        })}
      </section>
    </main>
  );
}
