"use client";

import { CarrosselIndicadores } from "@/components/carrossel-indicadores";
import type { IndicadorArea } from "@/lib/minha-area-resumo";

/**
 * Resumo dinâmico da Minha Área: usa o carrossel compartilhado
 * (base generalizada no corte do Dashboard admin, 27/12/2026).
 * Comportamento e textos são os aprovados por Jean para a
 * Minha Área — destaque com número/pendência, 1 por vez a cada
 * 4s, zeros recolhidos, "Nada pendente por aqui." se tudo zero.
 */
export function MinhaAreaResumo({
  indicadores,
  locale,
}: Readonly<{ indicadores: IndicadorArea[]; locale: string }>) {
  return <CarrosselIndicadores indicadores={indicadores} locale={locale} />;
}
