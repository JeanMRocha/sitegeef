import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Otimização de logo e favicon (27/12/2026): exibição usa cópia
// leve (-web) e o download da Identidade Visual continua servindo
// o arquivo original da marca, sem redução. Favicon é exibição
// pura, otimizado no mesmo caminho. Peso novo acima do orçamento
// reprova aqui e precisa ser otimizado antes de entrar.
const ORCAMENTOS: Record<string, number> = {
  "public/brand/logo-oficial-transparent-web.png": 160 * 1024,
  "public/brand/logo-oficial-web.jpg": 110 * 1024,
  "public/favicon.png": 32 * 1024,
  "public/favicon.ico": 16 * 1024,
};

describe("logo e favicon: peso máximo de exibição", () => {
  it("arquivos de exibição dentro do orçamento", () => {
    for (const [caminho, maximo] of Object.entries(ORCAMENTOS)) {
      const { size } = statSync(join(process.cwd(), caminho));
      expect(size, caminho).toBeLessThanOrEqual(maximo);
    }
  });

  it("download continua no arquivo original, exibição na cópia leve", () => {
    const brand = readFileSync(
      join(process.cwd(), "lib/institution-brand.ts"),
      "utf8",
    );
    expect(brand).toContain(
      'logoSemFundoUrl: "/brand/logo-oficial-transparent-web.png"',
    );
    expect(brand).toContain(
      'logoSemFundoDownloadUrl: "/brand/logo-oficial-transparent.png"',
    );
    expect(brand).toContain('logoComFundoUrl: "/brand/logo-oficial-web.jpg"');
    expect(brand).toContain(
      'logoComFundoDownloadUrl: "/brand/logo-oficial.jpg"',
    );
  });

  it("cabeçalhos e slide usam a cópia leve", () => {
    for (const caminho of [
      "components/site-header.tsx",
      "components/admin/admin-header.tsx",
      "components/reuniao-publica-slide.tsx",
    ]) {
      const fonte = readFileSync(join(process.cwd(), caminho), "utf8");
      expect(fonte, caminho).toContain("logo-oficial-transparent-web.png");
      expect(fonte, caminho).not.toContain(
        '"/brand/logo-oficial-transparent.png"',
      );
    }
  });
});
