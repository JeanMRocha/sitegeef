import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import {
  CARROSSEL_INTERVALO_MS,
  deveAvancarAutomatico,
  proximoIndice,
  selecionarIndicadores,
  type IndicadorArea,
} from "@/lib/minha-area-resumo";
import { rotaUsaMenuIcones } from "@/lib/menu-icones";
import { rotaTemCabecalhoSobreFoto } from "@/lib/site-header-overlay";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");
const minhaArea = read("app/minha-area/page.tsx");
const perfil = read("components/profile-page.tsx");
const resumo = read("components/minha-area-resumo.tsx");
// Carrossel generalizado para a base compartilhada no corte do
// Dashboard admin: contrato visual/comportamento mora lá.
const carrossel = read("components/carrossel-indicadores.tsx");
const css = read("styles/area-interna.css") + read("styles/carrossel-indicadores.css");

const indicador = (label: string, value: number, pendencia = false): IndicadorArea => ({
  href: "#biblioteca",
  label,
  note: "Biblioteca",
  value,
  pendencia,
});

describe("área interna: estatísticas dinâmicas (Jean, 27/12/2026)", () => {
  it("tudo zerado: nenhum destaque, todos recolhidos (print do Jean)", () => {
    const { destaques, recolhidos } = selecionarIndicadores([
      indicador("Empréstimos ativos", 0),
      indicador("Reservas", 0),
      indicador("Escalas", 0),
    ]);
    expect(destaques).toEqual([]);
    expect(recolhidos).toHaveLength(3);
  });

  it("só com número aparece em destaque; zero fica recolhido", () => {
    const { destaques, recolhidos } = selecionarIndicadores([
      indicador("Empréstimos ativos", 2),
      indicador("Reservas", 0),
      indicador("Escalas", 1),
    ]);
    expect(destaques.map((i) => i.label)).toEqual(["Empréstimos ativos", "Escalas"]);
    expect(recolhidos.map((i) => i.label)).toEqual(["Reservas"]);
  });

  it("pendência (vencido) vem primeiro, mesmo com número menor", () => {
    const { destaques } = selecionarIndicadores([
      indicador("Empréstimos ativos", 5),
      indicador("Empréstimos vencidos", 1, true),
    ]);
    expect(destaques[0].label).toBe("Empréstimos vencidos");
  });

  it("nenhum indicador some: destaques + recolhidos = todos", () => {
    const todos = [indicador("A", 0), indicador("B", 3), indicador("C", 0)];
    const { destaques, recolhidos } = selecionarIndicadores(todos);
    expect(destaques.length + recolhidos.length).toBe(todos.length);
  });

  it("recolhidos em expansível nativo; sem JS, faixa + expansível", () => {
    expect(resumo).toContain("CarrosselIndicadores");
    expect(carrossel).toContain("<details");
    expect(carrossel).toContain("Ver todos os indicadores");
    expect(carrossel).toContain("Nada pendente por aqui.");
    // Carrossel só liga após montar ([data-ativo]); antes vale a faixa.
    expect(carrossel).toContain("data-ativo");
    expect(css).toContain(".carrossel-indicadores-carrossel[data-ativo] .carrossel-indicadores-slide");
    expect(css).toContain("flex: 0 0 100%");
    expect(css).not.toContain("text-overflow");
  });
});

describe("área interna: carrossel 1 por vez (Jean, 27/12/2026)", () => {
  it("troca sozinho a cada ~4 segundos, girando nas pontas", () => {
    expect(CARROSSEL_INTERVALO_MS).toBe(4000);
    expect(proximoIndice(0, 3)).toBe(1);
    expect(proximoIndice(2, 3)).toBe(0);
    expect(proximoIndice(0, 3, -1)).toBe(2);
    expect(proximoIndice(0, 1)).toBe(0);
    expect(proximoIndice(0, 0)).toBe(0);
  });

  it("automático só com 2+, sem pausa e sem reduced-motion", () => {
    const base = { total: 3, pausado: false, movimentoReduzido: false };
    expect(deveAvancarAutomatico(base)).toBe(true);
    expect(deveAvancarAutomatico({ ...base, total: 1 })).toBe(false);
    expect(deveAvancarAutomatico({ ...base, total: 0 })).toBe(false);
    expect(deveAvancarAutomatico({ ...base, pausado: true })).toBe(false);
    expect(deveAvancarAutomatico({ ...base, movimentoReduzido: true })).toBe(false);
  });

  it("pausa ao tocar/focar/segurar, pontinhos, sem roubar foco nem anunciar", () => {
    expect(carrossel).toContain('"use client"');
    expect(carrossel).toContain("prefers-reduced-motion: reduce");
    expect(carrossel).toContain("onPointerDown");
    expect(carrossel).toContain("onFocus");
    expect(carrossel).toContain("Pausar a troca automática");
    expect(carrossel).toContain("carrossel-indicadores-ponto");
    expect(carrossel).toContain('aria-live="off"');
    expect(carrossel).toContain("tabIndex={foraDaVez ? -1 : undefined}");
    expect(css).toContain(".carrossel-indicadores-ponto");
    expect(css).toContain("transition: none");
  });
});

describe("área interna na base: Minha Área e Perfil", () => {
  it("rotas nas listas-fonte, sem abas de palavras", () => {
    for (const rota of ["/minha-area", "/perfil"]) {
      expect(rotaUsaMenuIcones(rota)).toBe(true);
      expect(rotaTemCabecalhoSobreFoto(rota)).toBe(true);
    }
    // Leitor fica para o próximo corte, fora das listas por ora.
    expect(rotaUsaMenuIcones("/leitor")).toBe(false);
  });

  it("herói da base com foto discreta da sede e título curto", () => {
    expect(minhaArea).toContain('image="sede"');
    expect(minhaArea).toContain('menuIcones={rotaUsaMenuIcones("/minha-area")}');
    expect(perfil).toContain('image="sede"');
    expect(perfil).toContain('menuIcones={rotaUsaMenuIcones("/perfil")}');
  });

  it("texto limpo: sem parágrafo longo nem grade de 6 espremida", () => {
    expect(minhaArea).not.toContain("Centralizada para consultar");
    expect(minhaArea).not.toContain("area-summary-grid");
    expect(minhaArea).not.toContain("Menu rápido");
    expect(perfil).not.toContain("Mantenha sua identidade limpa");
    expect(perfil).not.toContain("Como funciona");
  });

  it("nenhuma função some (seções, formulários, avatar, LGPD)", () => {
    for (const id of ["dados-pessoais", "privacidade", "pedido-titular", "biblioteca", "consentimentos"]) {
      expect(minhaArea).toContain(`id="${id}"`);
    }
    expect(perfil).toContain("updateProfile");
    expect(perfil).toContain("uploadAvatar");
    expect(perfil).toContain("LgpdFormNotice");
    expect(perfil).toContain("avatarUrl");
    expect(perfil).toContain('href="/minha-area"');
  });

  it("acessibilidade: 44px, foco visível, reduced-motion", () => {
    expect(css).toContain("min-height: 44px");
    expect(css).toContain(":focus-visible");
    expect(css).toContain("prefers-reduced-motion");
  });
});
