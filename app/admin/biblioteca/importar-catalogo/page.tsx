import Link from 'next/link';
import { ImportarCatalogoForm } from '../importar-catalogo-form';

export const metadata = { title: 'Importar catálogo - Biblioteca GEEF' };

export default function ImportarCatalogoPage() {
  return <div className="area-page">
    <div className="admin-page-header"><h1>Importar bibliografia</h1><Link href="/admin/biblioteca" className="profile-form-btn profile-form-btn-secondary">Voltar ao catálogo</Link></div>
    <ImportarCatalogoForm />
  </div>;
}
