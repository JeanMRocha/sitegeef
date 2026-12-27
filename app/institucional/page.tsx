import { Metadata } from "next";
import { getRequestLocale } from "@/lib/multilingual/server";
import { PublicHero } from "@/components/public-hero";
import { ListaSobreFoto } from "@/components/lista-sobre-foto";
import { rotaExibeBreadcrumb, rotaUsaMenuIcones } from "@/lib/menu-icones";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getRequestLocale();

  return {
    title: locale === "en" ? "Institutional | GEEF" : "Institucional | GEEF",
    description:
      locale === "en"
        ? "Credibility, affiliations and recognitions of GEEF. Brazilian Spiritist Federation, REUNIR II Serrana, 45th CEU."
        : "Credibilidade, filiações e reconhecimentos do GEEF. Federação Espírita Brasileira, REUNIR II Serrana, 45º CEU.",
  };
}

export default async function InstitucionalPage() {
  const locale = await getRequestLocale();
  const isEn = locale === "en";

  const copy = isEn
    ? {
        title: "Affiliations and federative structure",
        feb: "Brazilian Spiritist Federation",
        reunir: "Regional integration and unity in the Serra do RJ",
        ceu: "Regional coordination guiding the set of houses",
        geef: "Affiliated Spiritist house",
        febText:
          "FEB is the main representative institution of Spiritism in Brazil, with national work in education, research, publications and federative integration.",
        visit: "Visit febnet.org.br",
        structure: "Structure",
        reunirText:
          "Regional structure promoting doctrinal, operational and fraternal unity among Spiritist centers in the Serra region.",
        ceuText:
          "Coordination integrating and guiding the centers in the area, maintaining doctrinal coherence and cooperation.",
        geefText: "Study, practice and fraternal service.",
        geefSummary:
          "Grupo Espírita Elias Francis acts as an affiliated Spiritist house, promoting public meetings, evangelization, lectures and passes.",
        commitmentTitle: "Commitment",
        commitmentText:
          "Doctrine, transparency and fraternity guiding every activity of the house.",
      }
    : {
        title: "Filiações e estrutura federativa",
        feb: "Federação Espírita Brasileira",
        reunir: "Integração e unidade na região serrana do RJ",
        ceu: "Coordenação regional das casas da área",
        geef: "Casa espírita filiada",
        febText:
          "A FEB é a instituição máxima de representação do espiritismo no Brasil, com atuação em educação, pesquisa, publicações e integração federativa.",
        visit: "Visitar febnet.org.br",
        structure: "Estrutura",
        reunirText:
          "Estrutura regional responsável por promover unidade de doutrina, ação e fraternidade entre os centros da Serra do Rio.",
        ceuText:
          "Coordenação que integra e orienta os centros da área, mantendo coerência doutrinária e cooperação.",
        geefText: "Estudo, prática e serviço fraterno.",
        geefSummary:
          "O Grupo Espírita Elias Francis atua como casa espírita filiada, promovendo reuniões públicas, estudos, evangelização, palestras e passes.",
        commitmentTitle: "Compromisso",
        commitmentText:
          "Doutrina, transparência e fraternidade orientando cada atividade da casa.",
      };

  return (
    <main className="content-page content-page--public-flow">
      <PublicHero
        image="pioneiros"
        title={copy.title}
        breadcrumb={
          rotaExibeBreadcrumb("/institucional")
            ? {
                homeLabel: isEn ? "Home" : "Início",
                currentLabel: isEn ? "Affiliations" : "Credibilidade",
              }
            : undefined
        }
        menuIcones={rotaUsaMenuIcones("/institucional")}
        compact
      />

      <ListaSobreFoto image="pioneiros" ariaLabel={copy.structure}>
        <div className="lista-grade lista-grade--cartoes">
        <article className="lista-cartao">
          <h2>{copy.feb}</h2>
          <p>{copy.febText}</p>
          <a
            href="https://www.febnet.org.br"
            target="_blank"
            rel="noopener noreferrer"
            className="button button-secondary mt-1"
          >
            {copy.visit}
          </a>
        </article>

        <article className="lista-cartao">
          <h2>REUNIR II Serrana</h2>
          <p>{copy.reunirText}</p>
        </article>

        <article className="lista-cartao">
          <h2>45º CEU</h2>
          <p>{copy.ceuText}</p>
        </article>

        <article className="lista-cartao">
          <h2>Grupo Espírita Elias Francis</h2>
          <p>{copy.geefSummary}</p>
        </article>

        <article className="lista-cartao">
          <h2>{copy.commitmentTitle}</h2>
          <p>{copy.commitmentText}</p>
        </article>
        </div>
      </ListaSobreFoto>
    </main>
  );
}
