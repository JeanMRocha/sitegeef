import type { Metadata } from 'next';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';

export const metadata: Metadata = {
  title: 'Notícias e Eventos | GEEF',
  description: 'Acompanhe as notícias, eventos e comunicados oficiais do Grupo Espírita Elias Francis.',
};

type PublicacaoRow = {
  id: string;
  titulo: string;
  tipo?: string | null;
  conteudo?: string | null;
  publicado_em?: string | null;
  criado_em?: string | null;
};

export default async function NoticiasPage() {
  const supabase = await createClient();
  const { data } = await supabase
    .from('publicacoes')
    .select('id, titulo, tipo, conteudo, publicado_em, criado_em')
    .eq('status', 'publicado')
    .order('publicado_em', { ascending: false, nullsFirst: false })
    .order('criado_em', { ascending: false })
    .limit(30);

  const publicacoes = (data ?? []) as PublicacaoRow[];

  return (
    <main className="content-page">
      <section className="content-hero">
        <div className="content-hero-body">
          <div className="content-copy">
            <div className="content-copy-heading">
              <h1>Notícias e Eventos</h1>
              <Link className="content-hero-action" href="/agenda">
                Ver agenda <span aria-hidden="true">→</span>
              </Link>
            </div>
            <div className="content-copy-body">
              <p className="content-summary">
                Comunicados, eventos especiais e divulgações oficiais do Grupo Espírita Elias Francis.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="content-grid" aria-label="Publicações recentes">
        {publicacoes.length === 0 ? (
          <article className="content-card">
            <h2>Nenhuma notícia publicada no momento</h2>
            <p>
              Em breve publicaremos aqui os próximos eventos, comemorações e novidades da casa.
              Enquanto isso, confira nossa <Link href="/agenda">agenda de atividades</Link>.
            </p>
          </article>
        ) : (
          publicacoes.map((item) => {
            const refDate = item.publicado_em ?? item.criado_em;
            return (
              <article key={item.id} className="content-card">
                <p className="eyebrow">
                  {item.tipo || 'Notícia'}
                  {refDate ? ` · ${new Date(refDate).toLocaleDateString('pt-BR')}` : ''}
                </p>
                <h2>{item.titulo}</h2>
                {item.conteudo && <p>{item.conteudo}</p>}
              </article>
            );
          })
        )}
      </section>
    </main>
  );
}
