import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireModuleAccess: vi.fn(),
  saveMusicaAutor: vi.fn(),
  deleteMusicaAutor: vi.fn(),
  saveMusicaVersao: vi.fn(),
  deleteMusicaVersao: vi.fn(),
  invalidateMusicasCache: vi.fn(),
  revalidatePath: vi.fn(),
  redirect: vi.fn((path: string) => { throw new Error(`redirect:${path}`); }),
}));

vi.mock("@/lib/auth/permissions", () => ({ requireModuleAccess: mocks.requireModuleAccess }));
vi.mock("@/lib/musicas", () => ({
  saveMusicaAutor: mocks.saveMusicaAutor,
  deleteMusicaAutor: mocks.deleteMusicaAutor,
  saveMusicaVersao: mocks.saveMusicaVersao,
  deleteMusicaVersao: mocks.deleteMusicaVersao,
}));
vi.mock("@/lib/admin/cache", () => ({ invalidateMusicasCache: mocks.invalidateMusicasCache }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));

import { deleteMusicaAutorAction, saveMusicaAutorAction } from "@/app/admin/reuniao-publica/musica/autores/actions";
import { deleteMusicaVersaoAction, saveMusicaVersaoAction } from "@/app/admin/reuniao-publica/musica/versoes/actions";

const allowedProfiles = ["diretoria", "secretaria", "comunicacao"];

describe("RBAC das Server Actions de autores e versões", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireModuleAccess.mockRejectedValue(new Error("Access denied: pode_publicar required"));
  });

  it.each([
    ["criar/editar autor", () => saveMusicaAutorAction(new FormData()), mocks.saveMusicaAutor],
    ["excluir autor", () => deleteMusicaAutorAction(new FormData()), mocks.deleteMusicaAutor],
    ["criar/editar versão", () => saveMusicaVersaoAction(new FormData()), mocks.saveMusicaVersao],
    ["excluir versão", () => deleteMusicaVersaoAction("versao-1"), mocks.deleteMusicaVersao],
  ])("bloqueia %s quando chamada diretamente sem permissão", async (_label, action, save) => {
    await expect(action()).rejects.toThrow("Access denied");

    expect(mocks.requireModuleAccess).toHaveBeenCalledWith("pode_publicar", allowedProfiles);
    expect(save).not.toHaveBeenCalled();
  });

  it("autoriza e grava uma nova versão antes de redirecionar", async () => {
    mocks.requireModuleAccess.mockResolvedValue({ perfil: "comunicacao" });
    mocks.saveMusicaVersao.mockResolvedValue({ id: "versao-1" });
    const form = new FormData();
    form.set("nome", "  Elizabeth  ");

    await expect(saveMusicaVersaoAction(form)).rejects.toThrow("redirect:");

    expect(mocks.saveMusicaVersao).toHaveBeenCalledWith({ id: undefined, nome: "Elizabeth" });
  });
});
