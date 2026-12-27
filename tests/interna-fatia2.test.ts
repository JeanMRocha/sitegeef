import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

// Prints de Jean em 27/12/2026: ícones desproporcionais na
// lateral/perfil, menu lateral sempre exposto e excesso de
// ícones no topo fora de contexto. Fatia 2 da rodada interna.
describe("interna fatia 2: ícones padronizados", () => {
  it("registro único tem tamanho padrão; nenhum ícone nasce sem largura", () => {
    const registro = read("components/site-icons.tsx");
    expect(registro).toContain("size = 20");
    expect(registro).toContain("width={size}");
  });

  it("ícones de área passam size explícito, inclusive os do print", () => {
    const icones = read("components/admin/admin-menu-icones.tsx");
    expect(icones).toContain("<GroupIcon size={size} />");
    expect(icones).toContain("<CalendarIcon size={size} />");
    expect(icones).not.toContain("<GroupIcon />");
    expect(icones).not.toContain("<CalendarIcon />");
    expect(icones).toContain('case "biblioteca"');
    expect(icones).toContain('case "financeiro"');
  });

  it("CSS trava o tamanho renderizado na lateral, topo e perfil", () => {
    const css = read("styles/admin-menu-lateral.css");
    expect(css).toContain(".admin-lateral-capsula svg");
    expect(css).toContain(".admin-context-menu-capsula svg");
    expect(css).toContain("width: 20px");
    expect(css).toContain(".admin-user-menu-item-icone svg");
    expect(css).toContain("width: 18px");
  });
});

describe("interna fatia 2: gaveta e topo em contexto", () => {
  it("celular sem largura permanente roubada pelo menu", () => {
    const css = read("styles/admin-menu-lateral.css");
    expect(css).toContain(".admin-layout {\n  padding-left: 0;");
    expect(css).toContain("transform: translateX(-105%)");
    // Desktop mantém a lateral fixa.
    expect(css).toContain("@media (min-width: 1024px)");
    expect(css).toContain("padding-left: 14rem");
  });

  it("botão Mais abre a gaveta onde estão todos os itens", () => {
    const submenu = read("components/admin/admin-context-menu.tsx");
    expect(submenu).toContain("onMais");
    expect(submenu).toContain("Mais itens deste grupo");
    const lateral = read("components/admin/admin-menu-lateral.tsx");
    expect(lateral).toContain("onMais=");
    expect(lateral).toContain("setGrupoAberto(area)");
  });
});
