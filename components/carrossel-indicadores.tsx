"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import {
  CARROSSEL_INTERVALO_MS,
  deveAvancarAutomatico,
  proximoIndice,
  selecionarIndicadores,
  type IndicadorCarrossel,
} from "@/lib/carrossel-indicadores";

/**
 * Carrossel de indicadores — base compartilhada (Minha Área e
 * Dashboard admin). Só aparece em destaque o indicador com
 * número ou pendência, 1 cápsula larga por vez (rótulo inteiro,
 * sem corte), trocando sozinho a cada CARROSSEL_INTERVALO_MS,
 * pendência primeiro (pedido de Jean, 27/12/2026). Os zerados
 * ficam recolhidos no expansível nativo (<details>) em grade
 * larga; tudo zerado mostra o texto calmo, sem carrossel vazio.
 * Cada cápsula leva ao destino do indicador.
 *
 * Acessibilidade: pausa ao tocar/focar/segurar e no botão de
 * pausa; prefers-reduced-motion desliga a troca automática
 * (fica a navegação manual); aria-live desligado para não
 * anunciar cada troca; foco nunca é roubado (item fora da vez
 * sai da tabulação). Sem JS, o HTML inicial mostra a faixa de
 * cápsulas + expansível — nenhum dado some; o carrossel só
 * liga após montar.
 */
export function CarrosselIndicadores({
  indicadores,
  locale = "pt",
  rotulo,
  textoCalmo,
}: Readonly<{
  indicadores: IndicadorCarrossel[];
  locale?: string;
  /** Nome acessível da seção (ex.: "Resumo", "Indicadores"). */
  rotulo?: string;
  /** Linha exibida quando tudo está zerado. */
  textoCalmo?: string;
}>) {
  const { destaques, recolhidos } = selecionarIndicadores(indicadores);
  const en = locale === "en";
  const total = destaques.length;

  const [montado, setMontado] = useState(false);
  const [indice, setIndice] = useState(0);
  const [pausaManual, setPausaManual] = useState(false);
  const [sobre, setSobre] = useState(false);
  const [comFoco, setComFoco] = useState(false);
  const [segurando, setSegurando] = useState(false);
  const [abaOculta, setAbaOculta] = useState(false);
  const [movimentoReduzido, setMovimentoReduzido] = useState(false);

  useEffect(() => {
    setMontado(true);
    const consulta = window.matchMedia("(prefers-reduced-motion: reduce)");
    const aplicar = () => setMovimentoReduzido(consulta.matches);
    aplicar();
    consulta.addEventListener("change", aplicar);
    const visibilidade = () => setAbaOculta(document.hidden);
    visibilidade();
    document.addEventListener("visibilitychange", visibilidade);
    return () => {
      consulta.removeEventListener("change", aplicar);
      document.removeEventListener("visibilitychange", visibilidade);
    };
  }, []);

  const pausado = pausaManual || sobre || comFoco || segurando || abaOculta;
  const automatico =
    montado &&
    deveAvancarAutomatico({ total, pausado, movimentoReduzido });

  useEffect(() => {
    if (!automatico) return;
    const timer = window.setTimeout(() => {
      setIndice((atual) => proximoIndice(atual, total));
    }, CARROSSEL_INTERVALO_MS);
    return () => window.clearTimeout(timer);
  }, [automatico, indice, total]);

  const irPara = (novo: number) => setIndice(((novo % total) + total) % total);
  const carrosselAtivo = montado && total > 1;

  return (
    <section className="carrossel-indicadores" aria-label={rotulo ?? (en ? "Summary" : "Resumo")}>
      {total > 0 ? (
        <div
          className="carrossel-indicadores-carrossel"
          data-ativo={carrosselAtivo || undefined}
          role="region"
          aria-roledescription={en ? "carousel" : "carrossel"}
          aria-label={en ? "Highlights" : "Indicadores em destaque"}
          aria-live="off"
          onMouseEnter={() => setSobre(true)}
          onMouseLeave={() => setSobre(false)}
          onFocus={() => setComFoco(true)}
          onBlur={(evento) => {
            if (!evento.currentTarget.contains(evento.relatedTarget)) {
              setComFoco(false);
            }
          }}
          onPointerDown={() => setSegurando(true)}
          onPointerUp={() => setSegurando(false)}
          onPointerCancel={() => setSegurando(false)}
          onKeyDown={(evento) => {
            if (!carrosselAtivo) return;
            if (evento.key === "ArrowRight") irPara(indice + 1);
            if (evento.key === "ArrowLeft") irPara(indice - 1);
          }}
        >
          <div className="carrossel-indicadores-viewport">
            <div
              className="carrossel-indicadores-trilho"
              style={
                carrosselAtivo
                  ? { transform: `translateX(-${indice * 100}%)` }
                  : undefined
              }
            >
              {destaques.map((item, posicao) => {
                const foraDaVez = carrosselAtivo && posicao !== indice;
                return (
                  <div
                    key={item.label}
                    className="carrossel-indicadores-slide"
                    role="group"
                    aria-roledescription={en ? "item" : "indicador"}
                    aria-label={`${posicao + 1} ${en ? "of" : "de"} ${total}`}
                    aria-hidden={foraDaVez || undefined}
                  >
                    <Link
                      href={item.href}
                      tabIndex={foraDaVez ? -1 : undefined}
                      className={`carrossel-indicadores-capsula${item.pendencia ? " carrossel-indicadores-capsula--pendencia" : ""}`}
                    >
                      <strong>{item.value}</strong>
                      <span>
                        {item.label}
                        {item.note ? <small>{item.note}</small> : null}
                      </span>
                    </Link>
                  </div>
                );
              })}
            </div>
          </div>

          {carrosselAtivo && (
            <div className="carrossel-indicadores-controles">
              <button
                type="button"
                className="carrossel-indicadores-botao"
                aria-label={en ? "Previous indicator" : "Indicador anterior"}
                onClick={() => irPara(indice - 1)}
              >
                ‹
              </button>
              <div className="carrossel-indicadores-pontos">
                {destaques.map((item, posicao) => (
                  <button
                    key={item.label}
                    type="button"
                    className="carrossel-indicadores-ponto"
                    aria-label={`${en ? "Go to indicator" : "Ir para o indicador"} ${posicao + 1}: ${item.label}`}
                    aria-current={posicao === indice || undefined}
                    onClick={() => irPara(posicao)}
                  />
                ))}
              </div>
              {!movimentoReduzido && (
                <button
                  type="button"
                  className="carrossel-indicadores-botao"
                  aria-label={
                    pausaManual
                      ? en
                        ? "Resume automatic rotation"
                        : "Retomar a troca automática"
                      : en
                        ? "Pause automatic rotation"
                        : "Pausar a troca automática"
                  }
                  aria-pressed={pausaManual}
                  onClick={() => setPausaManual((atual) => !atual)}
                >
                  {pausaManual ? "▶" : "❚❚"}
                </button>
              )}
              <button
                type="button"
                className="carrossel-indicadores-botao"
                aria-label={en ? "Next indicator" : "Próximo indicador"}
                onClick={() => irPara(indice + 1)}
              >
                ›
              </button>
            </div>
          )}
        </div>
      ) : (
        <p className="carrossel-indicadores-calmo">
          {textoCalmo ?? (en ? "Nothing pending here." : "Nada pendente por aqui.")}
        </p>
      )}

      {recolhidos.length > 0 && (
        <details className="carrossel-indicadores-todos">
          <summary>
            {en
              ? `See all indicators (${indicadores.length})`
              : `Ver todos os indicadores (${indicadores.length})`}
          </summary>
          <div className="carrossel-indicadores-grade">
            {recolhidos.map((item) => (
              <Link key={item.label} href={item.href} className="carrossel-indicadores-capsula">
                <strong>{item.value}</strong>
                <span>
                  {item.label}
                  {item.note ? <small>{item.note}</small> : null}
                </span>
              </Link>
            ))}
          </div>
        </details>
      )}
    </section>
  );
}
