import type { ReactNode } from "react";
import { heroImageMedia, type HeroImageKey } from "@/lib/hero-images";

/**
 * Lista sobre foto — corpo das telas de lista (Escalas, Avisos,
 * Notícias) na mesma base das cenas de Quem Somos (fatia 2 do corpo,
 * decisão de Jean em 26/12/2026).
 *
 * Uma foto só, a da própria tela (fonte única lib/hero-images.ts),
 * fica fixa atrás da lista enquanto ela rola (sticky), com véu
 * uva/videira e brilho como nas cenas (.story-scene). Os itens são
 * cartões de vidro (.lista-cartao em styles/lista-sobre-foto.css):
 * leitura primeiro — vidro claro bem opaco, sem cartão escuro
 * alternado, porque lista é para escanear, não para cena editorial.
 *
 * Sem JS e sem animação obrigatória: a entrada suave é CSS e o
 * conteúdo nasce visível; prefers-reduced-motion desliga o efeito.
 * Nenhuma tela cria variante: lista nova = montar este componente
 * com a chave da foto dela e usar .lista-cartao nos itens.
 */
export function ListaSobreFoto({
  image,
  ariaLabel,
  children,
}: Readonly<{
  image: HeroImageKey;
  ariaLabel: string;
  children: ReactNode;
}>) {
  const media = heroImageMedia(image);

  return (
    <section className="lista-cena" aria-label={ariaLabel}>
      <div className="lista-cena-fundo" aria-hidden="true">
        <img
          src={media.src}
          alt=""
          className="lista-cena-bg"
          style={{ objectPosition: media.position }}
          loading="lazy"
        />
        <div className="lista-cena-scrim" />
        <div className="lista-cena-glow" />
      </div>
      <div className="lista-cena-inner">{children}</div>
    </section>
  );
}
