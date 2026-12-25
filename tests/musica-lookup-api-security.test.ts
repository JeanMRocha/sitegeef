import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireModuleAccess: vi.fn(),
  saveMusicaAutor: vi.fn(),
  saveMusicaVersao: vi.fn(),
}));

vi.mock("@/lib/auth/permissions", () => ({ requireModuleAccess: mocks.requireModuleAccess }));
vi.mock("@/lib/musicas", () => ({
  saveMusicaAutor: mocks.saveMusicaAutor,
  saveMusicaVersao: mocks.saveMusicaVersao,
}));

import { POST as criarAutor } from "@/app/api/musicas/autores/route";
import { POST as criarVersao } from "@/app/api/musicas/versoes/route";

const allowedProfiles = ["diretoria", "secretaria", "comunicacao"];
const endpoints = [
  ["autor", criarAutor, mocks.saveMusicaAutor],
  ["versão", criarVersao, mocks.saveMusicaVersao],
] as const;

function request(body: string) {
  return new Request("http://localhost/api/musicas/lookup", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body,
  });
}

describe.each(endpoints)("API de cadastro de %s", (_kind, post, save) => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireModuleAccess.mockResolvedValue({ perfil: "comunicacao" });
    save.mockResolvedValue({ id: "created", nome: "Nome" });
  });

  it("exige pode_publicar antes de processar a gravação", async () => {
    mocks.requireModuleAccess.mockRejectedValue(new Error("Access denied: pode_publicar required"));

    const response = await post(request(JSON.stringify({ nome: "Nome" })) as never);

    expect(response.status).toBe(403);
    expect(mocks.requireModuleAccess).toHaveBeenCalledWith("pode_publicar", allowedProfiles);
    expect(save).not.toHaveBeenCalled();
  });

  it("recusa JSON inválido sem gravar", async () => {
    const response = await post(request("{") as never);

    expect(response.status).toBe(400);
    expect(save).not.toHaveBeenCalled();
  });

  it("recusa nome ausente ou de tipo inválido", async () => {
    const response = await post(request(JSON.stringify({ nome: 7 })) as never);

    expect(response.status).toBe(400);
    expect(save).not.toHaveBeenCalled();
  });

  it("grava o nome normalizado após autorização", async () => {
    const response = await post(request(JSON.stringify({ nome: "  Nome  " })) as never);

    expect(response.status).toBe(200);
    expect(save).toHaveBeenCalledWith({ nome: "Nome" });
  });
});
