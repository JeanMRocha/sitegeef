import { createClient } from '@/lib/supabase/server';
import { checkModuleAccess, requireModuleAccess } from '@/lib/auth/permissions';
import { createPartner, transitionInterlibraryRequest } from './actions';
import { NewInterlibraryRequestForm } from './new-request-form';

export const metadata = { title: 'Intercâmbio entre bibliotecas - GEEF' };

const statusName: Record<string, string> = {
  solicitada: 'Solicitada', em_analise: 'Em análise', aprovada: 'Aprovada',
  em_transito: 'Em trânsito', recebida: 'Recebida', devolvida: 'Devolvida',
  recusada: 'Recusada', cancelada: 'Cancelada',
};
const nextStatuses: Record<string, string[]> = {
  solicitada: ['em_analise', 'aprovada', 'recusada', 'cancelada'],
  em_analise: ['aprovada', 'recusada', 'cancelada'],
  aprovada: ['em_transito', 'cancelada'],
  em_transito: ['recebida'],
  recebida: ['devolvida'],
};

export default async function InterbibliotecasPage({ searchParams }: {
  searchParams: Promise<{ erro?: string; salvo?: string }>;
}) {
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
  const params = await searchParams;
  const canOperate = await checkModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  const supabase = await createClient();
  const [{ data: partners, error: partnerError }, { data: requests, error: requestError }, { data: availableItems, error: itemsError }] = await Promise.all([
    (supabase as any).from('biblioteca_instituicoes_interbibliotecas').select('id,nome,sigla,ativo').order('nome').limit(1000),
    (supabase as any).from('biblioteca_solicitacoes_interbibliotecas')
      .select('id,direcao,titulo_referencia,autor_referencia,isbn_referencia,status,data_prevista_retorno,data_envio,data_recebimento,data_devolucao,observacao,criado_em,biblioteca_instituicoes_interbibliotecas(nome),pessoas(nome),biblioteca_interbibliotecas_copias(exemplar_id,devolvido_em,exemplares(codigo,situacao)),biblioteca_interbibliotecas_eventos(acao,status_anterior,status_novo,motivo,realizado_em)')
      .order('criado_em', { ascending: false }).limit(200),
    (supabase as any).from('exemplares').select('id,codigo,obra_id,origem,obras!inner(titulo,autor,isbn,ativo)')
      .eq('situacao', 'disponivel').eq('obras.ativo', true).order('codigo').limit(2000),
  ]);
  const availablePartners = (partners ?? []).filter((partner: any) => partner.ativo);
  const itemsForSelect = (availableItems ?? []).filter((item: any) => item.origem !== 'emprestimo_interbibliotecas').map((item: any) => {
    const work = Array.isArray(item.obras) ? item.obras[0] : item.obras;
    return { id: item.id, codigo: item.codigo, titulo: work?.titulo ?? 'Obra sem título', autor: work?.autor ?? null, isbn: work?.isbn ?? null };
  });
  const requestsFailed = Boolean(requestError);
  return <div className="area-page">
    <div className="admin-page-header"><div><span className="admin-dashboard-kicker">Biblioteca</span><h1 className="admin-page-title">Intercâmbio entre bibliotecas</h1><p className="admin-page-subtitle">Acompanhe solicitações de empréstimo com instituições parceiras, separadas das reservas dos leitores.</p></div></div>
    {params.salvo && <p role="status" className="inline-status inline-status-success">Alteração salva.</p>}
    {params.erro && <p role="alert" className="inline-status inline-status-warning">Não foi possível salvar. Confira os campos e a situação atual.</p>}
    {partnerError && <p role="alert" className="inline-status inline-status-warning">Não foi possível carregar as instituições parceiras.</p>}
    {requestsFailed && <p role="alert" className="inline-status inline-status-warning">Não foi possível carregar as solicitações.</p>}
    {canOperate && <section className="area-section"><h2>Instituição parceira</h2><form action={createPartner} className="admin-form module-grid align-start">
      <label className="profile-form-field"><span>Nome</span><input name="nome" required minLength={2} maxLength={160} className="profile-form-input" /></label>
      <label className="profile-form-field"><span>Sigla</span><input name="sigla" maxLength={20} className="profile-form-input" /></label>
      <label className="profile-form-field"><span>E-mail institucional</span><input type="email" name="email" maxLength={254} className="profile-form-input" /></label>
      <label className="profile-form-field"><span>Telefone</span><input name="telefone" maxLength={40} className="profile-form-input" /></label>
      <label className="profile-form-field"><span>Observação interna</span><input name="observacao" maxLength={1000} className="profile-form-input" /></label>
      <button type="submit" className="profile-form-btn profile-form-btn-primary">Cadastrar instituição</button>
    </form><p className="text-sm-muted">{availablePartners.length} instituição(ões) ativa(s). Os dados de contato não são exibidos na listagem.</p></section>}
    {canOperate && <section className="area-section"><h2>Nova solicitação</h2>{availablePartners.length ? <>
      <NewInterlibraryRequestForm partners={availablePartners.map((partner: any) => ({ id: partner.id, nome: partner.nome, sigla: partner.sigla }))} availableItems={itemsForSelect} />
      {itemsError && <p role="alert" className="text-sm-muted">Não foi possível consultar os exemplares do acervo.</p>}
      {!itemsError && !itemsForSelect.length && <p className="text-sm-muted">Não há exemplares disponíveis no momento. Pedidos enviados a outra biblioteca ainda podem ser registrados.</p>}
    </> : <p>Cadastre uma instituição parceira ativa antes de registrar solicitações.</p>}</section>}
    <section className="area-section"><h2>Solicitações recentes</h2>{!requestsFailed && !requests?.length ? <div className="area-empty"><p>Nenhuma solicitação interbibliotecas registrada.</p></div> : <div className="module-grid">
      {(requests ?? []).map((request: any) => {
        const partner = Array.isArray(request.biblioteca_instituicoes_interbibliotecas) ? request.biblioteca_instituicoes_interbibliotecas[0] : request.biblioteca_instituicoes_interbibliotecas;
        const person = Array.isArray(request.pessoas) ? request.pessoas[0] : request.pessoas;
        const copyLink = Array.isArray(request.biblioteca_interbibliotecas_copias)
          ? request.biblioteca_interbibliotecas_copias[0]
          : request.biblioteca_interbibliotecas_copias;
        const temporaryCopy = Array.isArray(copyLink?.exemplares) ? copyLink.exemplares[0] : copyLink?.exemplares;
        const events = request.biblioteca_interbibliotecas_eventos ?? [];
        return <article key={request.id} className="area-section"><div className="section-heading"><div><span className="eyebrow">{request.direcao === 'saida' ? 'Pedido enviado' : 'Pedido recebido'}</span><h3>{request.titulo_referencia}</h3><p className="text-sm-muted">{partner?.nome ?? 'Instituição indisponível'}{request.autor_referencia ? ` · ${request.autor_referencia}` : ''}</p></div><span className="inline-status">{statusName[request.status] ?? request.status}</span></div>
          <dl className="module-grid"><div><dt>ISBN</dt><dd>{request.isbn_referencia || '—'}</dd></div><div><dt>Data prevista de devolução</dt><dd>{request.data_prevista_retorno ? new Date(`${request.data_prevista_retorno}T12:00:00`).toLocaleDateString('pt-BR') : '—'}</dd></div><div><dt>Pessoa vinculada</dt><dd>{person?.nome ?? 'Não informada'}</dd></div><div><dt>Registrada em</dt><dd>{new Date(request.criado_em).toLocaleString('pt-BR')}</dd></div>{temporaryCopy && <div><dt>Cópia temporária</dt><dd>{temporaryCopy.codigo} · {copyLink.devolvido_em ? 'Devolvida à parceira' : temporaryCopy.situacao === 'emprestado' ? 'Emprestada a leitor' : temporaryCopy.situacao === 'reservado' ? 'Reservada a leitor' : 'Disponível para circulação'}</dd></div>}</dl>
          {request.observacao && <p>{request.observacao}</p>}
          <details><summary>Histórico ({events.length})</summary><ol>{events.map((event: any, index: number) => <li key={`${event.realizado_em}-${index}`}>{new Date(event.realizado_em).toLocaleString('pt-BR')} · {event.acao}{event.status_anterior ? ` · ${statusName[event.status_anterior] ?? event.status_anterior} → ` : ' · '}{statusName[event.status_novo] ?? event.status_novo}{event.motivo ? ` · ${event.motivo}` : ''}</li>)}</ol></details>
          {canOperate && nextStatuses[request.status]?.length ? <form action={transitionInterlibraryRequest} className="admin-form module-grid align-start"><input type="hidden" name="solicitacao_id" value={request.id} /><label className="profile-form-field"><span>Próxima situação</span><select name="status" className="profile-form-input">{nextStatuses[request.status].map((status) => <option key={status} value={status}>{statusName[status]}</option>)}</select></label><label className="profile-form-field"><span>Data do evento</span><input type="date" name="data" className="profile-form-input" /></label><label className="profile-form-field"><span>Motivo ou observação</span><input name="motivo" maxLength={1000} className="profile-form-input" /></label><button type="submit" className="profile-form-btn profile-form-btn-secondary">Atualizar situação</button></form> : null}
        </article>;
      })}
    </div>}</section>
    <p className="text-sm-muted">Ao aprovar um pedido recebido, o exemplar GEEF fica bloqueado contra empréstimo ou reserva local até a devolução. Quando um pedido enviado chega, a cópia temporária vinculada à solicitação entra na circulação habitual da Biblioteca. O sistema impede devolvê-la à parceira enquanto houver empréstimo local ou reserva pendente.</p>
  </div>;
}
