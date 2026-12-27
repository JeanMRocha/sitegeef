import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

// Prints de Jean em 27/12/2026: Minha Área quebrada no celular
// (herói deslocado, página mais larga que a tela) e admin
// pedindo login já logado. Fatia 1 da rodada mobile interna.
describe("interna fatia 1: overflow da área interna", () => {
  const css = read("styles/area-interna.css");

  it("grade da base tem coluna que encolhe, sem rolagem horizontal", () => {
    expect(css).toContain("grid-template-columns: minmax(0, 1fr)");
    expect(css).toContain(".area-page--base > *");
    expect(css).toContain(".profile-page--base > *");
    expect(css).toContain("min-width: 0");
  });

  it("faixa de cápsulas rola dentro dela mesma, sem alargar a página", () => {
    expect(css).toContain(".area-page--base .area-menu-nav");
    expect(css).toContain("overflow-x: auto");
    expect(css).toContain("max-width: 100%");
  });
});

describe("interna fatia 1: sessão única no admin", () => {
  it("só o resolvedor confirma a sessão; layout e gate não chamam getUser", () => {
    for (const path of [
      "app/admin/layout.tsx",
      "components/admin/admin-module-gate.tsx",
      "lib/auth/permissions.ts",
    ]) {
      expect(read(path)).not.toContain("auth.getUser()");
    }
    expect(read("lib/auth/sessao-requisicao.ts")).toContain("auth.getUser()");
  });

  it("nenhuma permissão muda: gate mantém perfil, flags e Acesso Negado", () => {
    const gate = read("components/admin/admin-module-gate.tsx");
    expect(gate).toContain("permissions.perfil === 'administrador'");
    expect(gate).toContain("AccessDenied");
    expect(gate).toContain("allowedPermissions");
  });
});
