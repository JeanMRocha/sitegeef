import type { Metadata } from "next";
import { listReuniaoPublicaAvisos } from "@/lib/reuniao-publica/avisos";
import type { CSSProperties } from "react";
import { PublicHero } from "@/components/public-hero";
import { ListaSobreFoto } from "@/components/lista-sobre-foto";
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

      <ListaSobreFoto image="avisos" ariaLabel="Avisos da reunião pública">
      <div className="lista-grade lista-grade--leitura">
        {avisos.length === 0 ? (
          <article className="lista-cartao">
            <h2>Nenhum aviso</h2>
            <p>Não há comunicados publicados no momento.</p>
          </article>
        ) : (
          avisos.map((aviso, index) => (
            <article
              key={aviso.id}
              className="lista-cartao"
              style={{ "--i": index } as CSSProperties}
            >
              <div className="lista-cabecalho">
                <h2>{aviso.titulo}</h2>
                {aviso.quando && <span className="lista-selo">{aviso.quando}</span>}
              </div>
              <p>{aviso.conteudo}</p>
            </article>
          ))
        )}
      </div>
      </ListaSobreFoto>
    </main>
  );
}
