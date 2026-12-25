import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { getPublicLibraryModsRecord } = vi.hoisted(() => ({ getPublicLibraryModsRecord: vi.fn() }));
vi.mock('@/lib/biblioteca/public-biblioteca', () => ({ getPublicLibraryModsRecord }));

import { GET } from '@/app/api/biblioteca/mods/[id]/route';
import type { PublicLibraryBook } from '@/lib/biblioteca/public-biblioteca';

const id = '11111111-2222-4333-8444-555555555555';
const book = {
  id,
  titulo: 'Livro público', autor: 'Autora GEEF', editora: 'Editora GEEF', categoria: 'Livro',
  sinopse: null, capa_url: null, publico: null,
  livro: [{ isbn: '9780000000000', idioma: null, serie: null, edicao: null, ano_publicacao: 2026, descricao_fisica: null, local_publicacao: null, classificacao: null, numero_chamada: null, atualizado_em: null }],
  exemplares: [], documentos_digitais: [], assuntos: [], marcadores: [], campos_personalizados: [],
} satisfies PublicLibraryBook;

function request(recordId = id) {
  return GET(new Request(`https://geef.example/api/biblioteca/mods/${recordId}`), { params: Promise.resolve({ id: recordId }) });
}

describe('rota pública MODS do catálogo', () => {
  beforeEach(() => vi.resetAllMocks());
  afterEach(() => vi.unstubAllEnvs());

  it('serve MODS XML da obra visível com cabeçalhos públicos seguros', async () => {
    getPublicLibraryModsRecord.mockResolvedValue(book);
    const response = await request();
    const xml = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('application/mods+xml');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('cache-control')).toContain('s-maxage=60');
    expect(xml).toContain('<title>Livro público</title>');
    expect(getPublicLibraryModsRecord).toHaveBeenCalledWith(id);
  });

  it('não consulta catálogo para identificador inválido', async () => {
    const response = await request('../../etc/passwd');

    expect(response.status).toBe(404);
    expect(getPublicLibraryModsRecord).not.toHaveBeenCalled();
  });

  it('retorna 404 para registro inexistente ou não visível', async () => {
    getPublicLibraryModsRecord.mockResolvedValue(null);
    const response = await request();

    expect(response.status).toBe(404);
    expect(getPublicLibraryModsRecord).toHaveBeenCalledWith(id);
  });

  it('falha sem revelar erro interno quando o catálogo está indisponível', async () => {
    getPublicLibraryModsRecord.mockRejectedValue(new Error('private database detail'));
    const response = await request();

    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain('private database detail');
    expect(response.headers.get('cache-control')).toBe('no-store');
  });
});
