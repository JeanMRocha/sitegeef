import { beforeEach, describe, expect, it, vi } from "vitest";

const repository = vi.hoisted(() => ({
  fetchMusicasBase: vi.fn(),
  getMusicaSessaoRecord: vi.fn(),
  patchMusicaSessaoRecord: vi.fn(),
  listMusicaSessaoRecords: vi.fn(),
  saveMusicaSessaoRecord: vi.fn(),
  deleteMusicaSessaoRecord: vi.fn(),
  getMusicaSlugById: vi.fn(),
  saveMusicaRecord: vi.fn(),
  deleteMusicaRecord: vi.fn(),
  getMusicaCreditoRecord: vi.fn(),
  listMusicaCreditoRecords: vi.fn(),
  saveMusicaCreditoRecord: vi.fn(),
  deleteMusicaCreditoRecord: vi.fn(),
}));

vi.mock("@/lib/musicas-repository", () => repository);

import { getMusicaBySlug, getMusicaSessaoComMusica, listPublicMusicas, type Musica, type MusicaSessao } from "@/lib/musicas";

function musica(id: string, status: Musica["status"]): Musica {
  return {
    id,
    slug: id,
    titulo: `Canção ${id}`,
    autor: "Equipe GEEF",
    tom: "C",
    versao: null,
    status,
    observacoes: `Nota interna ${id}`,
    youtube_url: null,
    audio_url: null,
    criado_em: "2026-12-01T00:00:00.000Z",
    atualizado_em: "2026-12-02T00:00:00.000Z",
    partes: [{ ordem: 1, tipo: "verso", titulo: "", conteudo: "Letra pública", destaque: false }],
  };
}

function sessao(overrides: Partial<MusicaSessao> = {}): MusicaSessao {
  const now = new Date().toISOString();
  return {
    id: "session-1",
    codigo_pareamento: "ABC234",
    nome_tela: "Tela QA",
    musica_id: "publica",
    modo: "exibicao",
    ativo: true,
    ultimo_acesso_em: now,
    criado_em: now,
    atualizado_em: now,
    ...overrides,
  };
}

describe("visibilidade pública das músicas", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("lista somente músicas ativas e remove observações internas", async () => {
    repository.fetchMusicasBase.mockResolvedValue([
      musica("publica", "ativa"),
      musica("rascunho", "rascunho"),
      musica("inativa", "inativa"),
    ]);

    const result = await listPublicMusicas();

    expect(result.map((item) => item.id)).toEqual(["publica"]);
    expect(result[0].observacoes).toBeNull();
  });

  it("não usa observações internas para filtrar a busca pública", async () => {
    repository.fetchMusicasBase.mockResolvedValue([musica("publica", "ativa")]);

    await expect(listPublicMusicas("Nota interna publica")).resolves.toEqual([]);
  });

  it("não disponibiliza por slug música em rascunho nem sua metadata", async () => {
    repository.fetchMusicasBase.mockResolvedValue([musica("privada", "rascunho")]);

    await expect(getMusicaBySlug("privada")).resolves.toBeNull();
  });

  it("não retorna conteúdo de música não ativa pela API de sessão", async () => {
    repository.getMusicaSessaoRecord.mockResolvedValue(sessao({ musica_id: "rascunho" }));
    repository.fetchMusicasBase.mockResolvedValue([musica("rascunho", "rascunho")]);

    const result = await getMusicaSessaoComMusica("ABC234");

    expect(result?.musica).toBeNull();
  });

  it("não expõe observações internas de música ativa em sessão pública", async () => {
    repository.getMusicaSessaoRecord.mockResolvedValue(sessao());
    repository.fetchMusicasBase.mockResolvedValue([musica("publica", "ativa")]);

    const result = await getMusicaSessaoComMusica("ABC234");

    expect(result?.musica).toMatchObject({ id: "publica", observacoes: null });
    expect(JSON.stringify(result)).not.toContain("Nota interna");
  });

  it("não retorna conteúdo quando a sessão já foi encerrada", async () => {
    repository.getMusicaSessaoRecord.mockResolvedValue(sessao({ ativo: false }));

    const result = await getMusicaSessaoComMusica("ABC234");

    expect(result?.musica).toBeNull();
    expect(repository.fetchMusicasBase).not.toHaveBeenCalled();
  });
});
