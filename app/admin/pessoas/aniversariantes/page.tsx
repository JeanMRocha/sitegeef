import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { requireModuleAccess } from '@/lib/auth/permissions';

export const metadata = {
  title: 'Aniversariantes do Mês - Admin GEEF',
};

const monthNames = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

type AniversarianteRow = {
  pessoa_id: string;
  nome: string;
  dia: number;
  mes: number;
};

export default async function AniversariantesPage({
  searchParams,
}: {
  searchParams?: Promise<{ mes?: string }>;
}) {
  await requireModuleAccess('pode_pessoas', ['administrador', 'diretoria', 'secretaria']);
  const params = await searchParams;
  const currentMonth = new Date().getMonth() + 1;
  const parsed = Number.parseInt(params?.mes ?? '', 10);
  const selectedMonth = Number.isInteger(parsed) && parsed >= 1 && parsed <= 12 ? parsed : currentMonth;

  const supabase = await createClient();
  const { data } = await supabase.rpc('pessoas_aniversariantes_mes', {
    p_mes: selectedMonth,
  });
  const rows = (data ?? []) as AniversarianteRow[];

  return (
    <div className="area-page">
      <div className="admin-page-header">
        <div>
          <span className="admin-dashboard-kicker">Pessoas • Minimização LGPD</span>
          <h1 className="admin-page-title">Aniversariantes — {monthNames[selectedMonth - 1]}</h1>
          <p className="admin-page-subtitle">
            Exibe apenas nome, dia e mês dos trabalhadores e pessoas ativas (sem ano de nascimento ou dados de contato).
          </p>
        </div>
        <div className="module-grid align-start">
          {monthNames.map((name, idx) => {
            const month = idx + 1;
            return (
              <Link
                key={month}
                href={`/admin/pessoas/aniversariantes?mes=${month}`}
                className={`admin-btn admin-btn-small ${month === selectedMonth ? 'admin-btn-primary' : 'admin-btn-secondary'}`}
              >
                {name.slice(0, 3)}
              </Link>
            );
          })}
        </div>
      </div>

      <section className="area-section">
        <div className="admin-card panel-accent-card">
          {rows.length === 0 ? (
            <div className="area-empty">
              <p>Nenhum aniversariante encontrado para {monthNames[selectedMonth - 1]}.</p>
            </div>
          ) : (
            <div className="table-surface">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Dia</th>
                    <th>Nome</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.pessoa_id}>
                      <td>
                        <strong>{String(row.dia).padStart(2, '0')}/{String(row.mes).padStart(2, '0')}</strong>
                      </td>
                      <td>{row.nome}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
