import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getUserPermissions: vi.fn(),
  saveMusicaPasse: vi.fn(),
  removeMusicaPasseAudio: vi.fn(),
  uploadMusicaPasseAudio: vi.fn(),
}));

vi.mock("@/lib/auth/permissions", () => ({ getUserPermissions: mocks.getUserPermissions }));
vi.mock("@/lib/musica-passes", () => ({ saveMusicaPasse: mocks.saveMusicaPasse }));
vi.mock("@/lib/musica-passes-storage", () => ({
  removeMusicaPasseAudio: mocks.removeMusicaPasseAudio,
  uploadMusicaPasseAudio: mocks.uploadMusicaPasseAudio,
}));

import { POST } from "@/app/api/admin/musica-passes/route";

describe("RBAC do upload de passes musicais", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getUserPermissions.mockResolvedValue(null);
    mocks.uploadMusicaPasseAudio.mockResolvedValue({ success: true, url: "https://storage.test/pass.mp3" });
    mocks.saveMusicaPasse.mockResolvedValue(undefined);
  });

  it("bloqueia usuário anônimo antes de ler o upload", async () => {
    const response = await POST(new Request("http://localhost/api/admin/musica-passes", { method: "POST" }) as never);

    expect(response.status).toBe(403);
    expect(mocks.uploadMusicaPasseAudio).not.toHaveBeenCalled();
    expect(mocks.saveMusicaPasse).not.toHaveBeenCalled();
  });

  it("permite o perfil de comunicação autorizado", async () => {
    mocks.getUserPermissions.mockResolvedValue({ perfil: "comunicacao", pode_publicar: false });
    const formData = new FormData();
    formData.set("titulo", "Passe de teste");
    formData.set("audio", new File(["audio"], "passe.mp3", { type: "audio/mpeg" }));

    const response = await POST(new Request("http://localhost/api/admin/musica-passes", {
      method: "POST",
      body: formData,
    }) as never);

    expect(response.status).toBe(201);
    expect(mocks.uploadMusicaPasseAudio).toHaveBeenCalledOnce();
    expect(mocks.saveMusicaPasse).toHaveBeenCalledWith({
      titulo: "Passe de teste",
      audio_url: "https://storage.test/pass.mp3",
      ativo: true,
    });
  });
});
