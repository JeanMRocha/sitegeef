import { statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { HERO_IMAGE_MAP } from "@/lib/hero-images";

// Otimização das fotos reais/editoriais (27/12/2026): mesmo nome,
// caminho, proporção e ponto focal — só peso menor. Orçamento: foto
// de herói no máximo 350 KB (geradas têm ~100–170 KB; reais otimizadas
// ficaram entre 120 e 319 KB). Foto nova acima disso reprova aqui e
// precisa ser otimizada antes de entrar, não depois.
const PESO_MAXIMO_BYTES = 350 * 1024;

describe("fotos de herói: peso máximo", () => {
  it("toda foto do mapa de heróis pesa no máximo 350 KB", () => {
    for (const [chave, media] of Object.entries(HERO_IMAGE_MAP)) {
      const { size } = statSync(join(process.cwd(), "public", media.src));
      expect(size, `${chave} (${media.src})`).toBeLessThanOrEqual(
        PESO_MAXIMO_BYTES,
      );
    }
  });
});
