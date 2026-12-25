import Link from 'next/link';
import { getBibliotecaConfiguracoes } from '../actions';

export const metadata = { title: 'Sistema da Biblioteca GEEF' };

export default async function BibliotecaSistemaPage() {
  const settings = await getBibliotecaConfiguracoes();
  return <div className="area-page">
    <div className="admin-page-header"><div><h1 className="admin-page-title">Sistema da Biblioteca</h1><p className="admin-page-subtitle">Regras ativas, ferramentas de operação e limites de infraestrutura.</p></div><Link href="/admin/biblioteca" className="profile-form-btn profile-form-btn-secondary">Voltar ao acervo</Link></div>
    <section className="area-section"><h2>Regras ativas de circulação</h2><div className="module-grid">
      <article className="admin-card"><p className="text-xs-muted">Prazo padrão</p><strong className="admin-page-title">{settings.prazo_padrao_dias} dias</strong></article>
      <article className="admin-card"><p className="text-xs-muted">Renovações</p><strong className="admin-page-title">{settings.max_renovacoes}</strong></article>
      <article className="admin-card"><p className="text-xs-muted">Empréstimos simultâneos por pessoa</p><strong className="admin-page-title">{settings.limite_emprestimos_pessoa ? settings.limite_emprestimos_pessoa : 'Sem limite'}</strong></article>
      <article className="admin-card"><p className="text-xs-muted">Associação ativa exigida</p><strong className="admin-page-title">{settings.exige_associacao_ativa ? 'Sim' : 'Não'}</strong></article>
      <article className="admin-card"><p className="text-xs-muted">Multa diária</p><strong className="admin-page-title">{Number(settings.multa_atraso_dia).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</strong></article>
    </div><Link href="/admin/biblioteca/regras" className="profile-form-btn profile-form-btn-secondary">Editar regras</Link></section>
    <section className="area-section"><h2>Operação e relatórios</h2><div className="module-grid">
      <Link href="/admin/biblioteca/relatorios" className="admin-card"><h3>Relatórios</h3><p>Filtros, CSV, impressão e definições salvas.</p></Link>
      <Link href="/admin/biblioteca/visitas" className="admin-card"><h3>Visitas à Biblioteca</h3><p>Contagem agregada diária de associados e visitantes.</p></Link>
      <Link href="/admin/biblioteca/inventarios" className="admin-card"><h3>Inventário do acervo</h3><p>Conferir exemplares e revisar ausências.</p></Link>
      <Link href="/admin/biblioteca/seriados" className="admin-card"><h3>Periódicos e fascículos</h3><p>Administrar assinaturas, previsões e recebimentos seriados.</p></Link>
      <Link href="/admin/biblioteca/cadastros" className="admin-card"><h3>Autoridades do catálogo</h3><p>Autores, editoras, assuntos, localizações e coleções.</p></Link>
      <Link href="/admin/biblioteca/associados" className="admin-card"><h3>Associações</h3><p>Tipos, elegibilidade e histórico de vigências.</p></Link>
    </div></section>
    <section className="area-section"><h2>Backup e manutenção</h2><div className="admin-card"><p>O backup e a restauração do banco são operações de infraestrutura no projeto Supabase. A Biblioteca não oferece exportação completa nem botão de reindexação: os índices de busca são mantidos pelo PostgreSQL. Consulte o runbook operacional antes de migrations ou recuperação.</p><p><Link href="/admin/sistema" className="profile-form-btn profile-form-btn-secondary">Abrir Sistema GEEF</Link></p></div></section>
  </div>;
}
