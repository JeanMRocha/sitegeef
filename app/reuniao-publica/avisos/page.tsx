import type { Metadata } from "next";
import { listReuniaoPublicaAvisos } from "@/lib/reuniao-publica/avisos";
import { PublicHero } from "@/components/public-hero";
import { rotaExibeBreadcrumb, rotaUsaMenuIcones } from "@/lib/menu-icones";

export const metadata: Metadata = {
  title: "Avisos da reunião pública | GEEF",
  description: "Comunicados e orientações da reunião pública do GEEF.",
};

export default async function ReuniaoPublicaAvisosPage() {
  const avisos = await listReuniaoPublicaAvisos(true);

  return (
    <main className="content-page content-page--public-flow reuniao-publica-avisos-page">
      <PublicHero
        image="avisos"
        title="Avisos"
        breadcrumb={
          rotaExibeBreadcrumb("/reuniao-publica/avisos")
            ? { homeLabel: "Início", currentLabel: "Avisos" }
            : undefined
        }
        menuIcones={rotaUsaMenuIcones("/reuniao-publica/avisos")}
        compact
      />

      <section className="content-grid reuniao-publica-avisos-list" aria-label="Avisos da reunião pública">
        {avisos.length === 0 ? (
          <article className="content-card content-card--glass reuniao-publica-aviso-item">
            <h2>Nenhum aviso</h2>
            <p>Não há comunicados publicados no momento.</p>
          </article>
        ) : (
          avisos.map((aviso) => (
            <article key={aviso.id} className="content-card content-card--glass reuniao-publica-aviso-item">
              <div className="content-card-heading-row">
                <h2>{aviso.titulo}</h2>
                {aviso.quando && <span className="content-badge-text">{aviso.quando}</span>}
              </div>
              <p>{aviso.conteudo}</p>
            </article>
          ))
        )}
      </section>
    </main>
  );
}
