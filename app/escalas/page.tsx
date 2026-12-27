import type { Metadata } from "next";
import type { CSSProperties } from "react";
import { schedule } from "@/lib/site-data";
import { getPublicEscalas } from "@/lib/escalas/public-escalas";
import { getRequestLocale } from "@/lib/multilingual/server";
import { PublicHero } from "@/components/public-hero";
import { ListaSobreFoto } from "@/components/lista-sobre-foto";
import { rotaExibeBreadcrumb, rotaUsaMenuIcones } from "@/lib/menu-icones";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getRequestLocale();

  return {
    title: locale === "en" ? "Schedules | GEEF" : "Escalas do GEEF",
    description:
      locale === "en"
        ? "Public schedule of GEEF activities and meetings."
        : "Agenda pública base das atividades e reuniões do GEEF.",
  };
}

function getMonthName(mes: number, locale: "pt" | "en"): string {
  const months =
    locale === "en"
      ? [
          "January",
          "February",
          "March",
          "April",
          "May",
          "June",
          "July",
          "August",
          "September",
          "October",
          "November",
          "December",
        ]
      : [
          "Janeiro",
          "Fevereiro",
          "Março",
          "Abril",
          "Maio",
          "Junho",
          "Julho",
          "Agosto",
          "Setembro",
          "Outubro",
          "Novembro",
          "Dezembro",
        ];

  return months[mes - 1] ?? (locale === "en" ? "Invalid month" : "Mês inválido");
}

function PublicFallback({ locale }: { locale: "pt" | "en" }) {
  return (
    <div className="lista-grade lista-grade--leitura">
      {schedule.map((item, index) => (
        <article
          key={item.title}
          className="lista-cartao"
          style={{ "--i": index } as CSSProperties}
        >
          <div className="lista-cabecalho">
            <h3>
              {locale === "en"
                ? item.title === "Estudo doutrinário"
                  ? "Doctrinal study"
                  : item.title === "Palestra pública"
                    ? "Public lecture"
                    : item.title === "Atendimento fraterno"
                      ? "Fraternal care"
                      : item.title === "Evangelização"
                        ? "Evangelization"
                        : item.title
                : item.title}
            </h3>
            <span className="lista-selo">
              {locale === "en"
                ? item.when
                    .replace("Terças", "Tuesdays")
                    .replace("Quintas-feiras", "Thursdays")
                    .replace("Sob agendamento", "By appointment")
                    .replace("Quintas-feiras, 19h00–20h00", "Thursdays, 7:00 PM–8:00 PM")
                : item.when}
            </span>
          </div>
          <p>
            {locale === "en"
              ? item.description
                  .replace("Leitura, conversa e reflexão sobre a Doutrina Espírita.", "Reading, conversation and reflection on Spiritist Doctrine.")
                  .replace("Palestra, acolhimento e encerramento com prece.", "Lecture, welcome and closing prayer.")
                  .replace("Escuta individual para quem busca apoio e orientação.", "One-on-one listening for those seeking support and guidance.")
                  .replace("Atividades e estudo voltados para crianças e jovens.", "Activities and study aimed at children and youth.")
              : item.description}
          </p>
        </article>
      ))}
    </div>
  );
}

export default async function EscalasPage() {
  const locale = await getRequestLocale();
  let escalas: Awaited<ReturnType<typeof getPublicEscalas>>["escalas"] = [];

  try {
    const result = await getPublicEscalas();
    escalas = result.escalas;
  } catch (error) {
    console.error("Falha ao carregar escalas públicas:", error);
  }

  return (
    <main className="content-page content-page--public-flow">
      <PublicHero
        image="salao"
        title={locale === "en" ? "Public activity schedule" : "Escalas e Agenda"}
        breadcrumb={
          rotaExibeBreadcrumb("/escalas")
            ? {
                homeLabel: locale === "en" ? "Home" : "Início",
                currentLabel: locale === "en" ? "Schedules" : "Escalas",
              }
            : undefined
        }
        menuIcones={rotaUsaMenuIcones("/escalas")}
        compact
      />

      <ListaSobreFoto
        image="salao"
        ariaLabel={locale === "en" ? "Public activity schedule" : "Escalas e agenda"}
      >
      {escalas.length > 0 ? (
        <div className="lista-grade lista-grade--leitura">
          {escalas.map((escala, index) => (
            <article
              key={escala.id}
              className="lista-cartao"
              style={{ "--i": index } as CSSProperties}
            >
              <h2 className="escala-mes-titulo">
                {getMonthName(escala.mes, locale)} {locale === "en" ? "of" : "de"} {escala.ano}
              </h2>

              <div className="escala-reunioes">
                {escala.reunioes?.map((reuniao) => (
                  <div key={reuniao.id} className="escala-reuniao">
                    <h3 className="escala-reuniao-titulo">
                      {locale === "en"
                        ? new Date(`${reuniao.data}T00:00:00`).toLocaleDateString("en-US", {
                            weekday: "long",
                            month: "long",
                            day: "numeric",
                          })
                        : `Quinta-feira, ${new Date(`${reuniao.data}T00:00:00`).toLocaleDateString("pt-BR", {
                            weekday: "long",
                            month: "long",
                            day: "numeric",
                          })}`}
                    </h3>

                    <div className="escala-linhas">
                      {(reuniao.escala_funcoes ?? []).slice(0, 3).map((ef) => (
                        <div
                          key={String(ef.id ?? `${ef.funcao_id}-${ef.pessoa_id}`)}
                          className="escala-linha escala-linha--funcoes"
                        >
                          <strong>{ef.funcoes?.nome ?? (locale === "en" ? "Role" : "Função")}</strong>
                          <span>{ef.pessoas?.nome ?? (locale === "en" ? "Unnamed" : "Sem nome")}</span>
                          <span className="escala-linha-detalhe">
                            {ef.substitutos?.nome ? `${locale === "en" ? "Sub" : "Sub"}: ${ef.substitutos.nome}` : ""}
                          </span>
                        </div>
                      ))}

                      {(reuniao.escala_passe ?? []).slice(0, 3).map((ep) => (
                        <div
                          key={String(ep.id ?? `${ep.posicao}-${ep.pessoa_id}`)}
                          className="escala-linha escala-linha--passe"
                        >
                          <strong>#{ep.posicao}</strong>
                          <span>{ep.pessoas?.nome ?? (locale === "en" ? "Unnamed" : "Sem nome")}</span>
                        </div>
                      ))}

                      {(reuniao.escala_evangelizacao ?? []).slice(0, 3).map((ee) => (
                        <div
                          key={String(ee.id ?? `${ee.pessoa_id}-${ee.tema_id}`)}
                          className="escala-linha escala-linha--evangelizacao"
                        >
                          <span>{ee.pessoas?.nome ?? (locale === "en" ? "Unnamed" : "Sem nome")}</span>
                          <span>{ee.temas_doutrinarios?.titulo ?? ee.tema_livre ?? (locale === "en" ? "Topic" : "Tema")}</span>
                          <span className="escala-linha-detalhe">
                            {ee.turma ? `(${ee.turma})` : ""}
                          </span>
                        </div>
                      ))}

                      {(reuniao.escala_palestras ?? []).slice(0, 3).map((ep) => (
                        <div
                          key={String(ep.id ?? `${ep.expositor_id}-${ep.tema_id}`)}
                          className="escala-linha escala-linha--palestras"
                        >
                          <strong>{ep.palestrantes?.nome ?? ep.expositores?.nome ?? (locale === "en" ? "Speaker" : "Expositor")}</strong>
                          <span>{ep.temas_doutrinarios?.titulo ?? ep.tema_livre ?? (locale === "en" ? "Topic" : "Tema")}</span>
                          <span className="escala-linha-detalhe">
                            {ep.palestrantes?.cidade ?? ep.cidade_origem ?? ep.tipo_palestra ?? ""}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <PublicFallback locale={locale} />
      )}
      </ListaSobreFoto>
    </main>
  );
}
