import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { buildFlashNoticeUrl } from '@/lib/notificacoes/flash-notice';
import { generateExemplarsByPattern, getObraById } from '../../../actions';
import { getCatalogReferences, getExemplarCodePatterns } from '../../../cadastros/actions';

export const metadata = { title: 'Gerar exemplares em lote - Biblioteca GEEF' };

async function handleSubmit(obraId: string, formData: FormData) {
  'use server';
  let generated: Array<{ exemplar_id: string; codigo: string }> | null = null;
  try {
    generated = await generateExemplarsByPattern({
      obra_id: obraId,
      padrao_id: String(formData.get('padrao_id') ?? ''),
      quantidade: Number(formData.get('quantidade')),
      localizacao_id: String(formData.get('localizacao_id') ?? '') || undefined,
      conservacao: String(formData.get('conservacao') ?? '') || undefined,
      origem: String(formData.get('origem') ?? '') || undefined,
    });
  } catch (error) {
    console.error('Erro ao gerar exemplares em lote:', error);
  }
  if (!generated?.length) {
    redirect(buildFlashNoticeUrl(`/admin/biblioteca/${obraId}/novo-exemplar/lote`, { variant: 'error', message: 'Não foi possível gerar os códigos. Confira o padrão e tente novamente.' }));
  }
  redirect(buildFlashNoticeUrl(`/admin/biblioteca/${obraId}`, { variant: 'success', message: `${generated.length} exemplares gerados em sequência.` }));
}

export default async function BatchExemplarsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: workId } = await params;
  const [work, patterns, references] = await Promise.all([
    getObraById(workId),
    getExemplarCodePatterns(true),
    getCatalogReferences(),
  ]);
  if (!work) notFound();

  return <div className="area-page">
    <div className="admin-page-header"><div><h1 className="admin-page-title">Gerar exemplares em lote</h1><p className="admin-page-subtitle">{work.titulo}</p></div><div className="module-grid"><Link href={`/admin/biblioteca/${workId}/novo-exemplar`} className="profile-form-btn profile-form-btn-secondary">Cadastro manual</Link><Link href="/admin/biblioteca/cadastros/padroes-codigo" className="profile-form-btn profile-form-btn-secondary">Gerenciar padrões</Link></div></div>
    {!patterns.length ? <section className="area-section"><h2>Cadastre um padrão primeiro</h2><p>O gerador precisa de um padrão ativo para reservar uma sequência exclusiva de códigos.</p><Link href="/admin/biblioteca/cadastros/padroes-codigo" className="profile-form-btn profile-form-btn-primary">Criar padrão de código</Link></section> : <section className="admin-card form-panel-centered-sm">
      <p className="text-sm-muted">A sequência é reservada no banco. Códigos já usados manualmente são pulados e duas gerações simultâneas recebem números diferentes.</p>
      <form action={handleSubmit.bind(null, workId)} className="admin-form">
        <label className="profile-form-field"><span>Padrão de código *</span><select name="padrao_id" className="profile-form-input" required>{patterns.map((pattern) => <option key={pattern.id} value={pattern.id}>{pattern.nome} · {pattern.prefixo}[número]{pattern.sufixo} · próximo candidato {String(pattern.proximo_numero).padStart(pattern.largura_numero, '0')}</option>)}</select></label>
        <label className="profile-form-field"><span>Quantidade *</span><input name="quantidade" type="number" min={1} max={500} defaultValue={1} required className="profile-form-input" /></label>
        <label className="profile-form-field"><span>Localização</span><select name="localizacao_id" className="profile-form-input"><option value="">— Sem localização —</option>{references.localizacoes.filter((location) => location.ativo).map((location) => <option key={location.id} value={location.id}>{location.nome}</option>)}</select></label>
        <label className="profile-form-field"><span>Conservação</span><select name="conservacao" className="profile-form-input"><option value="">— Não informada —</option><option value="excelente">Excelente</option><option value="bom">Bom</option><option value="regular">Regular</option><option value="danificado">Danificado</option></select></label>
        <label className="profile-form-field"><span>Origem</span><select name="origem" defaultValue="acervo" className="profile-form-input"><option value="acervo">Acervo institucional</option><option value="compra">Compra</option><option value="doacao">Doação</option></select></label>
        <div className="form-actions-row"><button type="submit" className="profile-form-btn profile-form-btn-primary">Gerar e cadastrar exemplares</button><Link href={`/admin/biblioteca/${workId}`} className="profile-form-btn profile-form-btn-secondary">Cancelar</Link></div>
      </form>
    </section>}
  </div>;
}
