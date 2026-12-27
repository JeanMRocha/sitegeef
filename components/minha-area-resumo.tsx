"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import {
  CARROSSEL_INTERVALO_MS,
  deveAvancarAutomatico,
  proximoIndice,
  selecionarIndicadores,
  type IndicadorArea,
} from "@/lib/minha-area-resumo";

/**
 * Resumo dinâmico da Minha Área (Jean, 27/12/2026): só aparece em
 * destaque o indicador com número ou pendência. Pedido dele no
 * mesmo dia: "efeito de carrossel onde pode ser 1 por vez, muda
 * para um tempo e depois muda" — os destaques passam em carrossel,
 * 1 cápsula larga por vez (rótulo inteiro, sem corte), trocando
 * sozinhos a cada CARROSSEL_INTERVALO_MS, pendência primeiro.
 * Os zerados ficam recolhidos no expansível nativo (<details>)
 * em grade larga; tudo zerado mostra "Nada pendente por aqui.",
 * sem carrossel vazio. Cada cápsula leva à seção na página.
 *
 * Acessibilidade: pausa ao tocar/focar/segurar e no botão de
 * pausa; prefers-reduced-motion desliga a troca automática (fica
 * a navegação manual); aria-live desligado para não anunciar cada
 * troca; foco nunca é roubado (item fora da vez sai da tabulação).
 * Sem JS, o HTML inicial mostra a faixa de cápsulas + expansível,
 * como antes — nenhum dado some; o carrossel só liga após montar.
 */
export function MinhaAreaResumo({
  indicadores,
  locale,
}: Readonly<{ indicadores: IndicadorArea[]; locale: string }>) {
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
    <section className="area-resumo" aria-label={en ? "Summary" : "Resumo"}>
      {total > 0 ? (
        <div
          className="area-resumo-carrossel"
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
          <div className="area-resumo-viewport">
            <div
              className="area-resumo-trilho"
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
                    className="area-resumo-slide"
                    role="group"
                    aria-roledescription={en ? "item" : "indicador"}
                    aria-label={`${posicao + 1} ${en ? "of" : "de"} ${total}`}
                    aria-hidden={foraDaVez || undefined}
                  >
                    <Link
                      href={item.href}
                      tabIndex={foraDaVez ? -1 : undefined}
                      className={`area-resumo-capsula${item.pendencia ? " area-resumo-capsula--pendencia" : ""}`}
                    >
                      <strong>{item.value}</strong>
                      <span>
                        {item.label}
                        <small>{item.note}</small>
                      </span>
                    </Link>
                  </div>
                );
              })}
            </div>
          </div>

          {carrosselAtivo && (
            <div className="area-resumo-controles">
              <button
                type="button"
                className="area-resumo-botao"
                aria-label={en ? "Previous indicator" : "Indicador anterior"}
                onClick={() => irPara(indice - 1)}
              >
                ‹
              </button>
              <div className="area-resumo-pontos">
                {destaques.map((item, posicao) => (
                  <button
                    key={item.label}
                    type="button"
                    className="area-resumo-ponto"
                    aria-label={`${en ? "Go to indicator" : "Ir para o indicador"} ${posicao + 1}: ${item.label}`}
                    aria-current={posicao === indice || undefined}
                    onClick={() => irPara(posicao)}
                  />
                ))}
              </div>
              {!movimentoReduzido && (
                <button
                  type="button"
                  className="area-resumo-botao"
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
                className="area-resumo-botao"
                aria-label={en ? "Next indicator" : "Próximo indicador"}
                onClick={() => irPara(indice + 1)}
              >
                ›
              </button>
            </div>
          )}
        </div>
      ) : (
        <p className="area-resumo-calmo">
          {en ? "Nothing pending here." : "Nada pendente por aqui."}
        </p>
      )}

      {recolhidos.length > 0 && (
        <details className="area-resumo-todos">
          <summary>
            {en
              ? `See all indicators (${indicadores.length})`
              : `Ver todos os indicadores (${indicadores.length})`}
          </summary>
          <div className="area-resumo-grade">
            {recolhidos.map((item) => (
              <Link key={item.label} href={item.href} className="area-resumo-capsula">
                <strong>{item.value}</strong>
                <span>
                  {item.label}
                  <small>{item.note}</small>
                </span>
              </Link>
            ))}
          </div>
        </details>
      )}
    </section>
  );
}
