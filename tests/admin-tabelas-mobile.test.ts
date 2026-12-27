import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import {
  MAX_COLUNAS_CARTAO,
  modoTabelaMobile,
  rotuloColuna,
} from "@/lib/admin-tabelas-mobile";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");
const layout = read("app/admin/layout.tsx");
const realcador = read("components/admin/admin-tabelas-mobile.tsx");
const css = read("styles/admin-tabelas-mobile.css");

describe("tabelas do admin no celular (Jean, 27/12/2026)", () => {
  it("listagem operacional vira cartão; relatório e tabela larga rolam", () => {
    const base = {
      colunas: 6,
      relatorioOuMarcada: false,
      estruturaComplexa: false,
    };
    expect(modoTabelaMobile(base)).toBe("cartao");
    expect(modoTabelaMobile({ ...base, relatorioOuMarcada: true })).toBe(
      "rolagem",
    );
    expect(modoTabelaMobile({ ...base, estruturaComplexa: true })).toBe(
      "rolagem",
    );
    expect(
      modoTabelaMobile({ ...base, colunas: MAX_COLUNAS_CARTAO + 1 }),
    ).toBe("rolagem");
    expect(modoTabelaMobile({ ...base, colunas: 0 })).toBe("rolagem");
  });

  it("rótulo vem do cabeçalho; vazio só vira Ação na última coluna", () => {
    expect(rotuloColuna("  Prazo   devolução ", 4, 7)).toBe(
      "Prazo devolução",
    );
    expect(rotuloColuna("", 6, 7)).toBe("Ação");
    expect(rotuloColuna("", 2, 7)).toBe("");
  });

  it("realçador único no layout, lendo o thead da própria tabela", () => {
    expect(layout).toContain("AdminTabelasMobile");
    expect(layout).toContain("import '@/styles/admin-tabelas-mobile.css';");
    /* Correção de sessão da #54 preservada no layout. */
    expect(layout).toContain("classificarSessaoAdmin");
    expect(realcador).toContain("table.admin-table");
    expect(realcador).toContain("thead th");
    expect(realcador).toContain("dataset.rotulo");
    expect(realcador).toContain("MutationObserver");
    expect(realcador).toContain("library-report-table-wrap");
  });

  it("cartão sem rolagem horizontal e ação de 44px com foco", () => {
    expect(css).toContain("@media (max-width: 767px)");
    expect(css).toContain(".admin-tabela-cartao");
    expect(css).toContain("content: attr(data-rotulo)");
    expect(css).toContain("min-width: 0");
    expect(css).toContain("min-height: 44px");
    expect(css).toContain("min-width: 44px");
    expect(css).toContain(":focus-visible");
    expect(css).toContain("prefers-reduced-motion");
  });

  it("rolagem sinalizada com degradê e primeira coluna fixa", () => {
    expect(css).toContain(".admin-tabela-rolagem");
    expect(css).toContain("mask-image: linear-gradient");
    expect(css).toContain("position: sticky");
    expect(css).toContain("scrollbar-width: thin");
  });
});
