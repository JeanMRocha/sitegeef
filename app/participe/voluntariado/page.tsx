import type { Metadata } from "next";
import { ContentPageView } from "@/components/content-page";
import { getRequestLocale } from "@/lib/multilingual/server";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getRequestLocale();
  return {
    title: locale === "en" ? "Volunteering | GEEF" : "Voluntariado | GEEF",
    description: locale === "en" ? "Ways to collaborate with GEEF." : "Formas de colaborar com o GEEF.",
  };
}

export default async function ParticipeVoluntariadoPage() {
  const locale = await getRequestLocale();
  const english = locale === "en";
  return (
    <ContentPageView
      locale={locale}
      slug="participe-voluntariado"
      rota="/participe/voluntariado"
      page={{
        title: english ? "Volunteering" : "Voluntariado",
        summary: english ? "Offer your time, care and skills to the house." : "Ofereça seu tempo, cuidado e habilidades à casa.",
        intro: english ? "Find a respectful way to collaborate with the activities and needs of GEEF." : "Encontre uma forma respeitosa de colaborar com as atividades e necessidades do GEEF.",
        ctaLabel: english ? "Read Bylaws & Rules" : "Conhecer Estatuto e Regras",
        ctaHref: "/estatuto-e-regras",
        sections: [{
          heading: english ? "Ways to help" : "Como se tornar tarefeiro",
          text: english
            ? "Create a regular user account to access the library and studies. Inside My Area, follow the guided 'Want to become a volunteer?' journey under the objective rules reviewed by the Board within 60 days."
            : "Crie sua conta de frequentador para usar a biblioteca e acompanhar os estudos. Dentro de Minha Área, acesse a jornada guiada 'Quer ser Tarefeiro?', analisada em até 60 dias pela Diretoria conforme regras objetivas e públicas.",
          bullets: english
            ? ["Objective rules visible to everyone.", "Study attendance and onboarding tracked transparently.", "Formal feedback ticket in case of denial."]
            : ["Regras objetivas e públicas aplicadas a todos.", "Apuração baseada no tempo de frequentador e presenças nos estudos.", "Prazo de 60 dias para sindicância e reunião de diretoria com devolutiva formal."],
        }],
      }}
    />
  );
}
