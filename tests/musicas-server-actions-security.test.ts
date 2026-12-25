import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireModuleAccess: vi.fn(),
  createMusicaSessao: vi.fn(),
  deleteMusica: vi.fn(),
  deleteMusicaSessao: vi.fn(),
  saveMusicaExibicaoPublica: vi.fn(),
  normalizePartes: vi.fn(),
  patchMusicaSessao: vi.fn(),
  listMusicaSessoes: vi.fn(),
  saveMusica: vi.fn(),
  saveMusicaSessao: vi.fn(),
  invalidateMusicasCache: vi.fn(),
  redirect: vi.fn((path: string) => { throw new Error(`redirect:${path}`); }),
}));

vi.mock("@/lib/auth/permissions", () => ({ requireModuleAccess: mocks.requireModuleAccess }));
vi.mock("@/lib/musicas", () => ({
  createMusicaSessao: mocks.createMusicaSessao,
  deleteMusica: mocks.deleteMusica,
  deleteMusicaSessao: mocks.deleteMusicaSessao,
  saveMusicaExibicaoPublica: mocks.saveMusicaExibicaoPublica,
  normalizePartes: mocks.normalizePartes,
  patchMusicaSessao: mocks.patchMusicaSessao,
  listMusicaSessoes: mocks.listMusicaSessoes,
  saveMusica: mocks.saveMusica,
  saveMusicaSessao: mocks.saveMusicaSessao,
}));
vi.mock("@/lib/admin/cache", () => ({ invalidateMusicasCache: mocks.invalidateMusicasCache }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));

import {
  createMusicaSessaoAction,
  deleteMusicaAction,
  deleteMusicaSessaoAction,
  encerrarTodasMusicaSessoesAction,
  saveMusicaAction,
  saveMusicaSessaoAction,
  setMusicaExibicaoPublicaAction,
  setMusicaSessaoAtivaAction,
} from "@/app/admin/reuniao-publica/musica/actions";

const allowedProfiles = ["diretoria", "secretaria", "comunicacao"];
const mutations = [
  mocks.createMusicaSessao,
  mocks.deleteMusica,
  mocks.deleteMusicaSessao,
  mocks.saveMusicaExibicaoPublica,
  mocks.patchMusicaSessao,
  mocks.saveMusica,
  mocks.saveMusicaSessao,
];

describe("RBAC das Server Actions de músicas e sessões", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireModuleAccess.mockRejectedValue(new Error("Access denied: pode_publicar required"));
  });

  it.each([
    ["criação/edição de música", () => saveMusicaAction(new FormData())],
    ["exclusão de música", () => deleteMusicaAction(new FormData())],
    ["configuração de sessão", () => saveMusicaSessaoAction(new FormData())],
    ["criação de sessão", () => createMusicaSessaoAction()],
    ["exibição pública", () => setMusicaExibicaoPublicaAction("musica-1")],
    ["ativação de sessão", () => setMusicaSessaoAtivaAction("codigo", false)],
    ["encerramento em lote", () => encerrarTodasMusicaSessoesAction()],
    ["exclusão de sessão", () => deleteMusicaSessaoAction("codigo")],
  ])("bloqueia %s antes de acessar os dados", async (_label, action) => {
    await expect(action()).rejects.toThrow("Access denied");

    expect(mocks.requireModuleAccess).toHaveBeenCalledWith("pode_publicar", allowedProfiles);
    for (const mutation of mutations) expect(mutation).not.toHaveBeenCalled();
  });

  it("permite criar sessão depois da autorização", async () => {
    mocks.requireModuleAccess.mockResolvedValue({ perfil: "secretaria" });
    mocks.createMusicaSessao.mockResolvedValue({ codigo_pareamento: "ABC123" });

    await expect(createMusicaSessaoAction()).rejects.toThrow("redirect:");

    expect(mocks.createMusicaSessao).toHaveBeenCalledOnce();
  });
});
