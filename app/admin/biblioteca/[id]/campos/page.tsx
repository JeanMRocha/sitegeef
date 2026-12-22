import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { buildFlashNoticeUrl } from '@/lib/notificacoes/flash-notice';
import { getWorkCustomFields, setWorkCustomFields } from '../../campos/actions';

export const metadata = { title: 'Campos personalizados da obra - Biblioteca GEEF' };

export default async function WorkCustomFieldsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let result: Awaited<ReturnType<typeof getWorkCustomFields>>;
  try { result = await getWorkCustomFields(id); } catch { notFound(); }

  async function save(formData: FormData) {
    'use server';
    const values = Object.fromEntries(result.fields.filter((field) => field.ativo).map((field) => [field.id, String(formData.get(`campo_${field.id}`) ?? '')]));
    try { await setWorkCustomFields(id, values); }
    catch { redirect(buildFlashNoticeUrl(`/admin/biblioteca/${id}/campos`, { variant: 'error', message: 'Não foi possível salvar os campos personalizados.' })); }
    redirect(buildFlashNoticeUrl(`/admin/biblioteca/${id}`, { variant: 'success', message: 'Campos personalizados salvos.' }));
  }

  return <div className="area-page">
    <div className="admin-page-header"><div><h1 className="admin-page-title">Campos personalizados da obra</h1><p className="admin-page-subtitle">Os campos marcados para o OPAC aparecem na ficha pública da obra.</p></div><Link href={`/admin/biblioteca/${id}`} className="profile-form-btn profile-form-btn-secondary">Voltar à obra</Link></div>
    <section className="area-section">
      {result.fields.filter((field) => field.ativo).length ? <form action={save} className="admin-form grid-auto-300">
        {result.fields.filter((field) => field.ativo).map((field) => {
          const name = `campo_${field.id}`;
          const value = result.values[field.id] ?? '';
          return <label key={field.id} className="profile-form-field"><span>{field.nome}</span>
            {field.tipo === 'texto' ? <input name={name} defaultValue={value} maxLength={500} className="profile-form-input" />
              : field.tipo === 'numero' ? <input name={name} type="number" step="any" defaultValue={value} className="profile-form-input" />
                : field.tipo === 'data' ? <input name={name} type="date" defaultValue={value} className="profile-form-input" />
                  : field.tipo === 'url' ? <input name={name} type="url" defaultValue={value} maxLength={1000} className="profile-form-input" />
                    : field.tipo === 'selecao' ? <select name={name} defaultValue={value} className="profile-form-input"><option value="">— Selecione —</option>{field.opcoes.map((option) => <option key={option} value={option}>{option}</option>)}</select>
                      : <select name={name} defaultValue={value} className="profile-form-input"><option value="">— Selecione —</option><option value="true">Sim</option><option value="false">Não</option></select>}
          </label>;
        })}
        <button type="submit" className="profile-form-btn profile-form-btn-primary">Salvar campos</button>
      </form> : <p>Nenhum campo está ativo. <Link href="/admin/biblioteca/campos">Gerenciar campos personalizados</Link>.</p>}
    </section>
  </div>;
}
