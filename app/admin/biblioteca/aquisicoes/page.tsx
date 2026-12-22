import Link from 'next/link';
import { checkModuleAccess } from '@/lib/auth/permissions';
import { createAcquisitionOrder, addAcquisitionOrderItem, getAcquisitionOrders, receiveAcquisitionOrderItem, registerAcquisitionQuote, saveMinimumAcquisitionQuotes, selectAcquisitionQuote, transitionAcquisitionOrder } from './actions';

export const metadata = { title: 'Pedidos de aquisição - Biblioteca GEEF' };

const statusNames: Record<string, string> = {
  rascunho: 'Rascunho', solicitado: 'Solicitado', aprovado: 'Aprovado', parcial: 'Recebido parcialmente', recebido: 'Recebido', cancelado: 'Cancelado',
};

export default async function BibliotecaAquisicoesPage() {
  const [canApproveAcquisitions, canOperate] = await Promise.all([
    checkModuleAccess('pode_aprovar_aquisicoes_biblioteca', ['administrador']),
    checkModuleAccess('pode_biblioteca_operar', ['bibliotecario']),
  ]);
  const { orders, suppliers, works, minimumQuotes } = await getAcquisitionOrders();
  async function createOrder(formData: FormData) { 'use server'; await createAcquisitionOrder(formData); }
  async function saveMinimum(formData: FormData) { 'use server'; await saveMinimumAcquisitionQuotes(formData); }
  return <div className="area-page">
    <div className="admin-page-header"><div><h1 className="admin-page-title">Pedidos de aquisição</h1><p className="admin-page-subtitle">Agrupe títulos, acompanhe aprovação e receba exemplares no acervo com histórico.</p></div><Link href="/admin/biblioteca/aquisicoes/relatorio" className="profile-form-btn profile-form-btn-secondary">Relatório de aquisições</Link></div>
    <section className="area-section"><h2>Regra de cotações</h2><p className="text-sm-muted">A aprovação exige o número configurado de propostas completas e válidas, cada uma de um fornecedor diferente. Use 0 para não exigir mínimo.</p>{canOperate ? <form action={saveMinimum} className="admin-form module-grid align-start"><label className="profile-form-field"><span>Mínimo de fornecedores cotados</span><input type="number" name="minimo_cotacoes_aquisicao" min="0" max="100" step="1" required defaultValue={minimumQuotes} className="profile-form-input" /></label><button type="submit" className="profile-form-btn profile-form-btn-secondary">Salvar regra</button></form> : <p className="text-sm-muted">Configuração disponível para operadores da Biblioteca.</p>}</section>
    <section className="area-section"><h2>Novo pedido</h2>{canOperate && suppliers.length ? <form action={createOrder} className="admin-form module-grid align-start">
      <label className="profile-form-field"><span>Fornecedor</span><select name="fornecedor_id" className="profile-form-input" required><option value="">Selecione</option>{suppliers.map((supplier: any) => <option key={supplier.id} value={supplier.id}>{supplier.nome}</option>)}</select></label>
      <label className="profile-form-field"><span>Observação</span><input name="observacao" maxLength={2000} className="profile-form-input" /></label>
      <button type="submit" className="profile-form-btn profile-form-btn-primary">Criar rascunho</button>
    </form> : <p>{canOperate ? 'Cadastre um fornecedor ativo em Cadastros do catálogo antes de abrir um pedido.' : 'Criação de pedidos disponível para operadores da Biblioteca.'}</p>}</section>
    <section className="area-section"><h2>Pedidos registrados</h2>
      {!orders.length ? <div className="area-empty"><p>Nenhum pedido de aquisição registrado.</p></div> : <div className="module-grid">
        {orders.map((order: any) => {
          const supplier = Array.isArray(order.biblioteca_fornecedores) ? order.biblioteca_fornecedores[0] : order.biblioteca_fornecedores;
          const orderItems = order.biblioteca_itens_pedido_aquisicao ?? [];
          const quotes = order.biblioteca_cotacoes_aquisicao ?? [];
          return <article key={order.id} id={order.id} className="area-section">
            <div className="section-heading"><div><p className="eyebrow">{order.numero}</p><h3>{supplier?.nome ?? 'Fornecedor removido'}</h3><p className="text-sm-muted">Criado em {new Date(order.criado_em).toLocaleDateString('pt-BR')}</p></div><span className="inline-status">{statusNames[order.status] ?? order.status}</span></div>
            {order.observacao && <p>{order.observacao}</p>}
            <details><summary>Histórico do pedido</summary><ul>{(order.biblioteca_pedido_aquisicao_eventos ?? []).map((event: any, index: number) => <li key={`${event.realizado_em}-${index}`}>{new Date(event.realizado_em).toLocaleString('pt-BR')} · {event.acao}{event.motivo ? ` · ${event.motivo}` : ''}</li>)}</ul></details>
            <div className="table-surface"><table className="admin-table"><thead><tr><th>Título</th><th>Solicitado</th><th>Recebido</th><th>Preço unitário</th><th>Ação</th></tr></thead><tbody>
              {orderItems.map((item: any) => {
                const work = Array.isArray(item.obras) ? item.obras[0] : item.obras;
                const balance = item.quantidade_solicitada - item.quantidade_recebida;
                return <tr key={item.id}><td>{work?.titulo ?? 'Obra indisponível'}</td><td>{item.quantidade_solicitada}</td><td>{item.quantidade_recebida}</td><td>{item.preco_unitario === null ? '—' : `R$ ${Number(item.preco_unitario).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`}</td><td>{canOperate && ['aprovado', 'parcial'].includes(order.status) && balance > 0 ? <form action={async (formData: FormData) => { 'use server'; await receiveAcquisitionOrderItem(item.id, formData); }} className="module-grid align-start"><label className="profile-form-field"><span>Receber agora (saldo {balance})</span><input type="number" name="quantidade" min="1" max={balance} defaultValue={balance} required className="profile-form-input" /></label><button className="profile-form-btn profile-form-btn-primary" type="submit">Registrar recebimento</button></form> : '—'}</td></tr>;
              })}
              {!orderItems.length && <tr><td colSpan={5}>Adicione pelo menos um título antes de solicitar aprovação.</td></tr>}
            </tbody></table></div>
            <section className="area-section"><h4>Cotações de fornecedores</h4>
              {!quotes.length ? <p className="text-sm-muted">Nenhuma cotação registrada.</p> : <div className="table-surface"><table className="admin-table"><thead><tr><th>Fornecedor</th><th>Validade</th><th>Total estimado</th><th>Situação</th><th>Ação</th></tr></thead><tbody>
                {quotes.map((quote: any) => {
                  const quoteSupplier = Array.isArray(quote.biblioteca_fornecedores) ? quote.biblioteca_fornecedores[0] : quote.biblioteca_fornecedores;
                  const quoteLines = quote.biblioteca_itens_cotacao_aquisicao ?? [];
                  const quoteTotal = Number(quote.frete ?? 0) + quoteLines.reduce((sum: number, line: any) => {
                    const item = orderItems.find((candidate: any) => candidate.id === line.item_pedido_id);
                    return sum + Number(line.preco_unitario) * Number(item?.quantidade_solicitada ?? 0);
                  }, 0);
                  return <tr key={quote.id}><td>{quoteSupplier?.nome ?? 'Fornecedor removido'}</td><td>{quote.validade ? new Date(`${quote.validade}T12:00:00`).toLocaleDateString('pt-BR') : 'Sem validade informada'}</td><td>R$ {quoteTotal.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</td><td>{quote.selecionada ? 'Selecionada' : 'Registrada'}</td><td>{canOperate && ['rascunho', 'solicitado'].includes(order.status) && !quote.selecionada ? <form action={async () => { 'use server'; await selectAcquisitionQuote(quote.id); }}><button type="submit" className="profile-form-btn profile-form-btn-secondary">Selecionar proposta</button></form> : '—'}</td></tr>;
                })}
              </tbody></table></div>}
              {canOperate && orderItems.length > 0 && ['rascunho', 'solicitado'].includes(order.status) && <details><summary>Registrar cotação recebida</summary><form action={async (formData: FormData) => { 'use server'; await registerAcquisitionQuote(order.id, formData); }} className="admin-form module-grid align-start">
                <label className="profile-form-field"><span>Fornecedor</span><select name="fornecedor_id" className="profile-form-input" required defaultValue=""><option value="" disabled>Selecione</option>{suppliers.map((option: any) => <option key={option.id} value={option.id}>{option.nome}</option>)}</select></label>
                <label className="profile-form-field"><span>Validade</span><input type="date" name="validade" className="profile-form-input" /></label>
                <label className="profile-form-field"><span>Frete total (R$)</span><input type="number" name="frete" min="0" max="9999999999.99" step="0.01" defaultValue="0" className="profile-form-input" /></label>
                {orderItems.map((item: any) => { const work = Array.isArray(item.obras) ? item.obras[0] : item.obras; return <label key={item.id} className="profile-form-field"><span>{work?.titulo ?? 'Obra'} · preço unitário (R$)</span><input type="number" name={`preco_${item.id}`} min="0" max="9999999999.99" step="0.01" required className="profile-form-input" /></label>; })}
                <label className="profile-form-field"><span>Observação</span><input name="observacao" maxLength={2000} className="profile-form-input" /></label>
                <button type="submit" className="profile-form-btn profile-form-btn-secondary">Registrar cotação</button>
              </form></details>}
            </section>
            {canOperate && order.status === 'rascunho' && <><form action={async (formData: FormData) => { 'use server'; await addAcquisitionOrderItem(order.id, formData); }} className="module-grid align-start"><label className="profile-form-field"><span>Adicionar título</span><select name="obra_id" required className="profile-form-input"><option value="">Selecione uma obra</option>{works.map((work: any) => <option key={work.id} value={work.id}>{work.titulo}{work.isbn ? ` · ${work.isbn}` : ''}</option>)}</select></label><label className="profile-form-field"><span>Quantidade</span><input type="number" name="quantidade" min="1" max="1000" defaultValue="1" required className="profile-form-input" /></label><label className="profile-form-field"><span>Preço unitário (R$)</span><input type="number" name="preco_unitario" min="0" step="0.01" className="profile-form-input" /></label><button type="submit" className="profile-form-btn profile-form-btn-secondary">Adicionar título</button></form>
              {orderItems.length > 0 && <form action={async () => { 'use server'; await transitionAcquisitionOrder(order.id, 'solicitar'); }}><button type="submit" className="profile-form-btn profile-form-btn-primary">Enviar para aprovação</button></form>}</>}
            {order.status === 'solicitado' && canApproveAcquisitions && <form action={async () => { 'use server'; await transitionAcquisitionOrder(order.id, 'aprovar'); }}><button type="submit" className="profile-form-btn profile-form-btn-primary">Aprovar pedido</button></form>}
            {canOperate && ['rascunho', 'solicitado', 'aprovado', 'parcial'].includes(order.status) && <details><summary>Cancelar pedido</summary><form action={async (formData: FormData) => { 'use server'; await transitionAcquisitionOrder(order.id, 'cancelar', formData); }} className="module-grid align-start"><label className="profile-form-field"><span>Motivo</span><input name="motivo" minLength={3} maxLength={500} required className="profile-form-input" /></label><button type="submit" className="profile-form-btn profile-form-btn-secondary">Confirmar cancelamento</button></form></details>}
          </article>;
        })}
      </div>}
    </section>
  </div>;
}
