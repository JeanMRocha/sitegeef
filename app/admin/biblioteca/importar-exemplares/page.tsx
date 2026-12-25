import Link from 'next/link';
import { ImportarExemplaresForm } from '../importar-exemplares-form';

export const metadata = { title: 'Importar exemplares - Biblioteca GEEF' };

export default function ImportarExemplaresPage() {
  return <div className="area-page">
    <div className="admin-page-header"><h1>Importar exemplares</h1><Link href="/admin/biblioteca" className="profile-form-btn profile-form-btn-secondary">Voltar ao catálogo</Link></div>
    <ImportarExemplaresForm />
  </div>;
}
