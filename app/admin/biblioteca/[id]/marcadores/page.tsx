import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { buildFlashNoticeUrl } from '@/lib/notificacoes/flash-notice';
import { getWorkMarkers, setWorkMarkers } from '../../cadastros/actions';

export const metadata = { title: 'Marcadores da obra - Biblioteca GEEF' };

export default async function WorkMarkersPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let result: Awaited<ReturnType<typeof getWorkMarkers>>;
  try {
    result = await getWorkMarkers(id);
  } catch {
    notFound();
  }

  async function save(formData: FormData) {
    'use server';
    try {
      await setWorkMarkers(id, formData.getAll('marcador_id').map(String));
    } catch {
      redirect(buildFlashNoticeUrl(`/admin/biblioteca/${id}/marcadores`, { variant: 'error', message: 'Não foi possível salvar os marcadores.' }));
    }
    redirect(buildFlashNoticeUrl(`/admin/biblioteca/${id}`, { variant: 'success', message: 'Marcadores da obra atualizados.' }));
  }

  const selected = new Set(result.selectedIds);
  return <div className="area-page">
    <div className="admin-page-header">
      <div><h1 className="admin-page-title">Marcadores bibliográficos</h1><p className="admin-page-subtitle">Associe marcadores à obra. Os marcadores ativos aparecem no catálogo público.</p></div>
      <Link href={`/admin/biblioteca/${id}`} className="profile-form-btn profile-form-btn-secondary">Voltar à obra</Link>
    </div>
    <section className="area-section">
      <form action={save} className="admin-form">
        {result.markers.length ? <div className="module-grid">
          {result.markers.map((marker) => {
            const checked = selected.has(marker.id);
            return <label key={marker.id} className="profile-form-field">
              <span><input type="checkbox" name="marcador_id" value={marker.id} defaultChecked={checked} disabled={!marker.ativo && !checked} /> {marker.nome}{marker.ativo ? '' : ' (inativo)'}</span>
              {marker.url && <small>{marker.url}</small>}
            </label>;
          })}
        </div> : <p>Nenhum marcador cadastrado. Crie marcadores em <Link href="/admin/biblioteca/cadastros">Cadastros do catálogo</Link>.</p>}
        <button type="submit" className="profile-form-btn profile-form-btn-primary">Salvar marcadores</button>
      </form>
    </section>
  </div>;
}
