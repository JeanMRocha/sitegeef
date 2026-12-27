import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { rotaUsaMenuIcones } from "@/lib/menu-icones";
import { rotaTemCabecalhoSobreFoto } from "@/lib/site-header-overlay";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");
const leitor = read("app/leitor/page.tsx");
const historico = read("app/leitor/historico/page.tsx");
const associacao = read("app/leitor/associacao/page.tsx");
const contentPage = read("components/content-page.tsx");
const layout = read("app/layout.tsx");
const cssArea = read("styles/area-interna.css");
const cssProgramacao = read("styles/programacao-mobile.css");

describe("área do leitor na base (Jean, 27/12/2026)", () => {
  it("rotas nas listas-fonte, alias incluído", () => {
    for (const rota of ["/leitor", "/leitor/historico", "/leitor/associacao", "/biblioteca/leitor"]) {
      expect(rotaUsaMenuIcones(rota)).toBe(true);
      expect(rotaTemCabecalhoSobreFoto(rota)).toBe(true);
    }
  });

  it("herói com foto de assunto, menu de ícones e título curto, sem emoji", () => {
    for (const fonte of [leitor, historico, associacao]) {
      expect(fonte).toContain("PublicHero");
      expect(fonte).toContain('image="historia-estudo"');
      expect(fonte).toContain("rotaUsaMenuIcones(");
      expect(fonte).not.toContain("area-hero");
      expect(fonte).not.toContain("stat-grid");
    }
    expect(leitor).not.toContain("👋");
  });

  it("estatísticas no carrossel compartilhado, pendência primeiro", () => {
    expect(leitor).toContain("CarrosselIndicadores");
    expect(leitor).toContain("pendencia: true");
    expect(leitor).toContain('href: "#emprestimos"');
  });

  it("empréstimo antes de multa; nenhuma função some", () => {
    expect(leitor.indexOf('id="emprestimos"')).toBeLessThan(leitor.indexOf('id="multas"'));
    for (const trecho of ["renewReaderLoan", "cancelReaderReservation", "summarizeLibraryFinePayments", "/leitor/historico", "/leitor/associacao"]) {
      expect(leitor).toContain(trecho);
    }
    expect(historico).toContain("getReaderLoanHistory");
    expect(historico).not.toContain("admin-table");
    expect(associacao).toContain("MembershipCard");
    expect(associacao).toContain("library_reader_list_own_associations");
  });

  it("listas em cartão de vidro e ações de 44px com foco visível", () => {
    expect(leitor).toContain("lista-cartao");
    expect(cssArea).toContain(".leitor-acao");
    expect(cssArea).toContain("min-height: 44px");
    expect(cssArea).toContain(":focus-visible");
    expect(cssArea).toContain("prefers-reduced-motion");
  });
});

describe("Programação mobile (Jean, 27/12/2026)", () => {
  it("empilhado no celular da base (até 719px), 4×2 em tablet", () => {
    expect(cssProgramacao).toContain("@media (max-width: 719px)");
    expect(cssProgramacao).toContain("display: block");
    expect(cssProgramacao).toContain("min-height: 44px");
    expect(cssProgramacao).toContain("overflow-wrap: anywhere");
    expect(cssProgramacao).toContain("repeat(4, minmax(0, 1fr))");
    expect(layout).toContain('import "@/styles/programacao-mobile.css";');
  });

  it("ícones da sequência no registro único, sem conjunto paralelo", () => {
    expect(contentPage).toContain("MusicIcon");
    expect(contentPage).toContain('from "@/components/site-icons"');
    expect(contentPage).not.toContain("@/components/icons");
    expect(contentPage).toContain('className="programacao-sequence"');
  });
});
