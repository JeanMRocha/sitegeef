import Link from "next/link";
import { PublicHero } from "@/components/public-hero";
import { ListaSobreFoto } from "@/components/lista-sobre-foto";
import { rotaExibeBreadcrumb, rotaUsaMenuIcones } from "@/lib/menu-icones";

export const metadata = {
  title: "Reunião pública | GEEF",
  description: "Programação, músicas, avisos, leituras, escalas e transmissão da reunião pública do GEEF.",
};

const LINKS = [
  { href: "/reuniao-publica/programacao", title: "Programação", desc: "Sequência e horários da reunião" },
  { href: "/reuniao-publica/live", title: "Ao vivo", desc: "Acompanhe a apresentação" },
  { href: "/reuniao-publica/escalas", title: "Escalas", desc: "Agenda e funções da casa" },
  { href: "/reuniao-publica/musicas", title: "Músicas", desc: "Repertório e passes" },
  { href: "/reuniao-publica/avisos", title: "Avisos", desc: "Comunicados recentes" },
  { href: "/reuniao-publica/leitura", title: "Leituras", desc: "Referências e textos de apoio" },
];

export default function ReuniaoPublicaPage() {
  return (
    <main className="content-page content-page--public-flow">
      <PublicHero
        image="reuniao-noite"
        title="Reunião pública"
        breadcrumb={
          rotaExibeBreadcrumb("/reuniao-publica")
            ? { homeLabel: "Início", currentLabel: "Reunião pública" }
            : undefined
        }
        menuIcones={rotaUsaMenuIcones("/reuniao-publica")}
        compact
      />

      <ListaSobreFoto image="reuniao-noite" ariaLabel="Áreas da reunião pública">
        <div className="lista-grade lista-grade--cartoes">
          {LINKS.map((item) => (
            <Link key={item.href} href={item.href} className="lista-cartao lista-cartao--link">
              <h2>{item.title}</h2>
              <p>{item.desc}</p>
            </Link>
          ))}
        </div>
      </ListaSobreFoto>
    </main>
  );
}
