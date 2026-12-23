import { unstable_cache } from "next/cache";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { parsePublicCatalogCqlQuery } from "@/lib/biblioteca/public-cql";
import type { OaiPmhPageRequest } from "@/lib/biblioteca/oai-pmh";

export type PublicLibraryBook = {
  id: string;
  titulo: string;
  autor: string | null;
  editora: string | null;
  categoria: string | null;
  sinopse: string | null;
  capa_url: string | null;
  publico: string | null;
  autores?: Array<{ nome: string; papel: string; ordem: number }>;
  livro: Array<{ isbn: string | null; idioma: string | null; serie: string | null; edicao: string | null; ano_publicacao: number | null; descricao_fisica: string | null; local_publicacao: string | null; classificacao: string | null; numero_chamada: string | null; atualizado_em: string | null; identificadores?: Array<{ tipo: string; valor: string }> }>;
  exemplares: Array<{ id: string; situacao: string | null; situacao_config?: { ativo: boolean; impede_emprestimo: boolean; controlado_circulacao: boolean } | null }>;
  documentos_digitais: Array<{ id: string; titulo: string; nome_arquivo: string }>;
  assuntos: Array<{ id: string; nome: string; principal: boolean }>;
  marcadores: Array<{ id: string; nome: string; url: string | null }>;
  campos_personalizados: Array<{ id: string; nome: string; tipo: string; valor: string }>;
};

export type PublicLibrarySearch = {
  cql?: string;
  busca?: string;
  titulo?: string;
  autor?: string;
  editora?: string;
  categoria?: string;
  isbn?: string;
  idioma?: string;
  serie?: string;
};

export type PublicLibrarySort = 'titulo_asc' | 'titulo_desc';
const MAX_PUBLIC_LIBRARY_RECORDS = 10_000;
const RSS_FEED_ITEMS = 50;

export function getPublicLibrarySourcePage(page: number, totalPages: number, sort: PublicLibrarySort) {
  return sort === 'titulo_desc' ? totalPages - page + 1 : page;
}

export function orderPublicLibraryWorkIds(workIds: string[], sort: PublicLibrarySort) {
  return sort === 'titulo_desc' ? [...workIds].reverse() : workIds;
}

async function loadPublicLibraryBooks(search: PublicLibrarySearch = {}, strict = false, workId?: string, workIds?: string[], includeHidden = false, maxRecords = MAX_PUBLIC_LIBRARY_RECORDS, includeAuthors = false) {
  if (workIds && workIds.length === 0) return [];
  if (workIds && workIds.length > maxRecords) throw new Error(`O catálogo público excedeu o limite operacional de ${maxRecords.toLocaleString('pt-BR')} obras.`);
  const supabase = createServiceRoleClient();
  let bookIds: string[] | null = null;
  const filters = Object.fromEntries(Object.entries(search).map(([key, value]) => [key, value?.trim().slice(0, 120) ?? ''])) as Record<keyof PublicLibrarySearch, string>;
  if (Object.values(filters).some(Boolean)) {
    const { data: matches, error: searchError } = await (supabase as any)
      .rpc('biblioteca_buscar_catalogo_visivel_avancada', {
        p_busca: filters.busca || null,
        p_titulo: filters.titulo || null,
        p_autor: filters.autor || null,
        p_editora: filters.editora || null,
        p_categoria: filters.categoria || null,
        p_isbn: filters.isbn || null,
        p_idioma: filters.idioma || null,
        p_serie: filters.serie || null,
      });
    if (searchError) {
      if (strict) throw new Error('Falha ao buscar o catálogo público.');
      return [];
    }
    bookIds = (matches ?? []) as string[];
    if (!bookIds.length) return [];
  }

  type PublicBookRow = Omit<PublicLibraryBook, 'livro' | 'documentos_digitais'> & {
    livro_id: string;
    livro: PublicLibraryBook['livro'] | { isbn: string | null; idioma: string | null; serie: string | null; edicao: string | null; ano_publicacao: number | null; descricao_fisica: string | null; local_publicacao: string | null; classificacao: string | null; numero_chamada: string | null; atualizado_em?: string | null; ativo?: boolean } | null;
  };
  const books: PublicBookRow[] = [];
  let cursor: string | null = null;
  for (;;) {
    const pageLimit = workId || workIds
      ? Math.min(1000, maxRecords, workIds?.length ?? 1)
      : Math.min(1000, maxRecords - books.length + 1);
    let query = supabase.from('obras')
      .select('id,livro_id,titulo,autor,editora,categoria,sinopse,capa_url,publico,livro:catalogo_livros!inner(isbn,idioma,serie,edicao,ano_publicacao,descricao_fisica,local_publicacao,classificacao,numero_chamada,atualizado_em,ativo),exemplares(id,situacao)')
      .eq('ativo', true).eq('livro.ativo', true).order('id').limit(pageLimit);
    if (!includeHidden) query = query.eq('livro.opac_visivel', true);
    if (workId) query = query.eq('id', workId);
    if (workIds) query = query.in('id', workIds);
    if (bookIds) query = query.in('livro_id', bookIds);
    if (cursor) query = query.gt('id', cursor);
    const { data, error } = await query;
    if (error) {
      if (strict) throw new Error('Falha ao consultar o catálogo público.');
      return [];
    }
    const page = (data ?? []) as unknown as PublicBookRow[];
    if (books.length + page.length > maxRecords) {
      throw new Error(`O catálogo público excedeu o limite operacional de ${maxRecords.toLocaleString('pt-BR')} obras.`);
    }
    books.push(...page);
    if (workId || workIds || page.length < pageLimit) break;
    const nextCursor = page[page.length - 1]?.id;
    if (!nextCursor || nextCursor === cursor) {
      if (strict) throw new Error('Paginação do catálogo público não avançou.');
      break;
    }
    cursor = nextCursor;
  }
  if (workIds) {
    const order = new Map(workIds.map((id, index) => [id, index]));
    books.sort((a, b) => (order.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (order.get(b.id) ?? Number.MAX_SAFE_INTEGER));
  } else {
    books.sort((a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR'));
  }
  const catalogIds = [...new Set(books.map((book) => book.livro_id).filter(Boolean))];
  const related = async (table: string, selection: string) => {
    const rows: any[] = [];
    for (let index = 0; index < catalogIds.length; index += 10) {
      const { data, error } = await (supabase as any).from(table).select(selection).in('livro_id', catalogIds.slice(index, index + 10));
      if (error) {
        if (strict) throw new Error('Falha ao carregar metadados do catálogo público.');
        continue;
      }
      rows.push(...(data ?? []));
    }
    return { data: rows, error: null };
  };
  const [authorResult, identifierResult, documentResult, markerResult, customFieldResult, subjectResult, situationResult] = await Promise.all([
    includeAuthors
      ? related('catalogo_livro_autores', 'livro_id,ordem,papel,autor:catalogo_autores(nome,ativo)')
      : Promise.resolve({ data: [], error: null }),
    related('catalogo_identificadores', 'livro_id,tipo,valor'),
    related('biblioteca_acervo_digital', 'id,livro_id,titulo,nome_arquivo,visibilidade,publicado,ativo'),
    related('catalogo_livro_marcadores', 'livro_id,marcador:catalogo_marcadores(id,nome,url,ativo)'),
    related('catalogo_livro_campos_personalizados', 'livro_id,valor,campo:catalogo_campos_personalizados(id,nome,tipo,ativo,exibir_no_opac)'),
    related('catalogo_livro_assuntos', 'livro_id,principal,assunto:catalogo_assuntos(id,nome,ativo)'),
    (supabase as any).from('biblioteca_situacoes_exemplares').select('codigo,ativo,impede_emprestimo,controlado_circulacao'),
  ]);
  if (strict && situationResult.error) throw new Error('Falha ao carregar metadados do catálogo público.');
  const authorsByBook = new Map<string, Array<{ nome: string; papel: string; ordem: number }>>();
  if (!authorResult.error) {
    for (const row of (authorResult.data ?? []) as Array<{ livro_id: string; ordem: number; papel: string; autor: { nome: string; ativo: boolean } | null }>) {
      if (!row.autor?.ativo) continue;
      authorsByBook.set(row.livro_id, [...(authorsByBook.get(row.livro_id) ?? []), { nome: row.autor.nome, papel: row.papel, ordem: row.ordem }]);
    }
    for (const authors of authorsByBook.values()) authors.sort((a, b) => a.ordem - b.ordem);
  }
  const identifiersByBook = new Map<string, Array<{ tipo: string; valor: string }>>();
  if (!identifierResult.error) {
    for (const row of (identifierResult.data ?? []) as Array<{ livro_id: string; tipo: string; valor: string }>) {
      identifiersByBook.set(row.livro_id, [...(identifiersByBook.get(row.livro_id) ?? []), { tipo: row.tipo, valor: row.valor }]);
    }
  }
  const documentsByBook = new Map<string, Array<{ id: string; titulo: string; nome_arquivo: string }>>();
  const markersByBook = new Map<string, Array<{ id: string; nome: string; url: string | null }>>();
  const customFieldsByBook = new Map<string, Array<{ id: string; nome: string; tipo: string; valor: string }>>();
  const subjectsByBook = new Map<string, Array<{ id: string; nome: string; principal: boolean }>>();
  const situationsByCode = new Map<string, { ativo: boolean; impede_emprestimo: boolean; controlado_circulacao: boolean }>();
  if (!situationResult.error) {
    for (const status of (situationResult.data ?? []) as Array<{ codigo: string; ativo: boolean; impede_emprestimo: boolean; controlado_circulacao: boolean }>) {
      situationsByCode.set(status.codigo, { ativo: status.ativo, impede_emprestimo: status.impede_emprestimo, controlado_circulacao: status.controlado_circulacao });
    }
  }
  if (!markerResult.error) {
    for (const row of (markerResult.data ?? []) as Array<{ livro_id: string; marcador: { id: string; nome: string; url: string | null; ativo: boolean } | null }>) {
      if (!row.marcador?.ativo) continue;
      markersByBook.set(row.livro_id, [...(markersByBook.get(row.livro_id) ?? []), { id: row.marcador.id, nome: row.marcador.nome, url: row.marcador.url }]);
    }
  }
  if (!customFieldResult.error) {
    for (const row of (customFieldResult.data ?? []) as Array<{ livro_id: string; valor: string; campo: { id: string; nome: string; tipo: string; ativo: boolean; exibir_no_opac: boolean } | null }>) {
      if (!row.campo?.ativo || !row.campo.exibir_no_opac) continue;
      customFieldsByBook.set(row.livro_id, [...(customFieldsByBook.get(row.livro_id) ?? []), { id: row.campo.id, nome: row.campo.nome, tipo: row.campo.tipo, valor: row.valor }]);
    }
  }
  if (!subjectResult.error) {
    for (const row of (subjectResult.data ?? []) as Array<{ livro_id: string; principal: boolean; assunto: { id: string; nome: string; ativo: boolean } | null }>) {
      if (!row.assunto?.ativo) continue;
      subjectsByBook.set(row.livro_id, [...(subjectsByBook.get(row.livro_id) ?? []), { id: row.assunto.id, nome: row.assunto.nome, principal: row.principal }]);
    }
  }
  if (!documentResult.error) {
    for (const document of (documentResult.data ?? []) as Array<{ id: string; livro_id: string; titulo: string; nome_arquivo: string; visibilidade: string; publicado: boolean; ativo: boolean }>) {
      if (!document.ativo || !document.publicado || document.visibilidade !== 'publico') continue;
      documentsByBook.set(document.livro_id, [...(documentsByBook.get(document.livro_id) ?? []), { id: document.id, titulo: document.titulo, nome_arquivo: document.nome_arquivo }]);
    }
  }
  return books.map((book) => {
    const catalog = Array.isArray(book.livro) ? book.livro[0] : book.livro;
    return {
      ...book,
      autores: includeAuthors ? (authorsByBook.get(book.livro_id) ?? []).slice(0, 50) : undefined,
      exemplares: book.exemplares.map((exemplar) => ({ ...exemplar, situacao_config: situationsByCode.get(exemplar.situacao ?? '') })),
      livro: [{ isbn: catalog?.isbn ?? null, idioma: catalog?.idioma ?? null, serie: catalog?.serie ?? null, edicao: catalog?.edicao ?? null, ano_publicacao: catalog?.ano_publicacao ?? null, descricao_fisica: catalog?.descricao_fisica ?? null, local_publicacao: catalog?.local_publicacao ?? null, classificacao: catalog?.classificacao ?? null, numero_chamada: catalog?.numero_chamada ?? null, atualizado_em: catalog?.atualizado_em ?? null, identificadores: identifiersByBook.get(book.livro_id) ?? [] }],
      documentos_digitais: documentsByBook.get(book.livro_id) ?? [],
      assuntos: subjectsByBook.get(book.livro_id) ?? [],
      marcadores: markersByBook.get(book.livro_id) ?? [],
      campos_personalizados: customFieldsByBook.get(book.livro_id) ?? [],
    };
  });
}

const getCachedPublicLibraryBooks = unstable_cache(() => loadPublicLibraryBooks(), ["public-library-books"], {
  revalidate: 60,
  tags: ["public-library-books"],
});
const getCachedPublicLibraryBook = unstable_cache((workId: string) => loadPublicLibraryBooks({}, false, workId), ["public-library-book"], {
  revalidate: 60,
  tags: ["public-library-books"],
});
const getCachedPublicLibraryModsRecord = unstable_cache(
  (workId: string) => loadPublicLibraryBooks({}, true, workId, undefined, false, 1, true),
  ["public-library-mods-record"],
  { revalidate: 60, tags: ["public-library-books"] },
);
async function loadPublicLibraryBookBySlimsP2pId(numericId: string) {
  if (!/^\d{1,16}$/.test(numericId)) return null;
  const supabase = createServiceRoleClient();
  const { data, error } = await (supabase as any).from('obras')
    .select('id,livro:catalogo_livros!inner(ativo,opac_visivel)')
    .eq('slims_p2p_id', numericId)
    .eq('ativo', true)
    .eq('livro.ativo', true)
    .eq('livro.opac_visivel', true)
    .limit(2);
  if (error) throw new Error('Falha ao localizar o registro P2P do catálogo público.');
  if ((data ?? []).length > 1) throw new Error('O identificador P2P colidiu entre obras do catálogo.');
  const workId = data?.[0]?.id;
  if (!workId) return null;
  const books = await loadPublicLibraryBooks({}, true, workId);
  return books[0] ?? null;
}
const getCachedPublicLibraryBookBySlimsP2pId = unstable_cache(loadPublicLibraryBookBySlimsP2pId, ["public-library-p2p-book"], {
  revalidate: 60,
  tags: ["public-library-books"],
});
const getCachedOaiPmhBooks = unstable_cache(() => loadPublicLibraryBooks({}, true, undefined, undefined, true), ["public-library-books-oai-pmh"], {
  revalidate: 60,
  tags: ["public-library-books"],
});
async function loadPublicLibraryOaiIdentifyMetadata() {
  const supabase = createServiceRoleClient();
  const { data, error } = await (supabase as any).from('obras')
    .select('id,livro:catalogo_livros!inner(atualizado_em,ativo)')
    .eq('ativo', true)
    .eq('livro.ativo', true)
    .order('atualizado_em', { referencedTable: 'livro', ascending: true, nullsFirst: true })
    .order('id', { ascending: true })
    .limit(1);
  if (error) throw new Error('Falha ao carregar a identificação do repositório OAI-PMH.');
  const row = data?.[0] as { id?: string; livro?: { atualizado_em?: string | null } | Array<{ atualizado_em?: string | null }> } | undefined;
  const catalog = Array.isArray(row?.livro) ? row.livro[0] : row?.livro;
  const updatedAt = catalog?.atualizado_em ? new Date(catalog.atualizado_em) : null;
  const earliestDatestamp = updatedAt && !Number.isNaN(updatedAt.getTime())
    ? updatedAt.toISOString().slice(0, 10)
    : '2000-01-01';
  return { earliestDatestamp, sampleWorkId: row?.id ?? null };
}
const getCachedOaiPmhIdentifyMetadata = unstable_cache(loadPublicLibraryOaiIdentifyMetadata, ['public-library-oai-identify'], {
  revalidate: 60,
  tags: ['public-library-books'],
});
const getCachedRssBooks = unstable_cache(async () => {
  const supabase = createServiceRoleClient();
  const { data, error } = await (supabase as any).from('obras')
    .select('id,livro:catalogo_livros!inner(ativo,opac_visivel,atualizado_em)')
    .eq('ativo', true)
    .eq('livro.ativo', true)
    .eq('livro.opac_visivel', true)
    .order('atualizado_em', { referencedTable: 'livro', ascending: false })
    .order('id', { ascending: true })
    .limit(RSS_FEED_ITEMS);
  if (error) throw new Error('Falha ao carregar novidades do catálogo público.');
  const workIds = (data ?? []).map((row: { id: string }) => row.id);
  return workIds.length ? loadPublicLibraryBooks({}, true, undefined, workIds, false, RSS_FEED_ITEMS) : [];
}, ['public-library-rss-books'], { revalidate: 300, tags: ['public-library-books'] });

export async function listPublicLibraryBooks(search?: string | PublicLibrarySearch) {
  const filters = typeof search === 'string' ? { busca: search } : search;
  if (!filters || !Object.values(filters).some((value) => value?.trim())) return getCachedPublicLibraryBooks();
  return loadPublicLibraryBooks(filters);
}

export async function listPublicLibraryBooksPage(
  search: PublicLibrarySearch = {},
  requestedPage = 1,
  pageSize = 24,
  sort: PublicLibrarySort = 'titulo_asc',
  availabilityOnly = false,
) {
  const safePageSize = Math.max(1, Math.min(Math.floor(pageSize) || 24, 100));
  const safeRequestedPage = Math.max(1, Math.min(Math.floor(requestedPage) || 1, 100_000));
  const cql = search.cql?.trim().slice(0, 500) ?? '';
  const filters = Object.fromEntries(
    Object.entries(search).filter(([key]) => key !== 'cql').map(([key, value]) => [key, value?.trim().slice(0, 120) ?? '']),
  ) as Record<string, string>;
  const cqlQuery = cql ? parsePublicCatalogCqlQuery(cql) : null;
  const hasCqlSort = Boolean(cqlQuery?.sort?.length);
  const supabase = createServiceRoleClient();
  const fetchPage = async (page: number) => {
    const { data, error } = cqlQuery
      ? await (supabase as any).rpc('library_public_catalog_cql_page', {
        p_ast: cqlQuery.ast,
        p_pagina: page,
        p_por_pagina: safePageSize,
        p_somente_disponiveis: availabilityOnly,
        p_sort: cqlQuery.sort,
      })
      : await (supabase as any).rpc('library_public_catalog_page', {
        p_busca: filters.busca || null,
        p_titulo: filters.titulo || null,
        p_autor: filters.autor || null,
        p_editora: filters.editora || null,
        p_categoria: filters.categoria || null,
        p_isbn: filters.isbn || null,
        p_idioma: filters.idioma || null,
        p_serie: filters.serie || null,
        p_pagina: page,
        p_por_pagina: safePageSize,
        p_somente_disponiveis: availabilityOnly,
      });
    if (error) throw new Error('Falha ao buscar a página pública do catálogo.');
    return (data ?? []) as Array<{ obra_id: string | null; total_count: number | string }>;
  };

  const firstPageRows = await fetchPage(safeRequestedPage);
  const total = Number(firstPageRows[0]?.total_count ?? 0);
  const totalPages = Math.max(1, Math.ceil(total / safePageSize));
  const page = Math.min(safeRequestedPage, totalPages);
  const sourcePage = hasCqlSort ? page : getPublicLibrarySourcePage(page, totalPages, sort);
  const pageRows = sourcePage === safeRequestedPage ? firstPageRows : await fetchPage(sourcePage);
  const orderedIds = pageRows.flatMap((row) => row.obra_id ? [row.obra_id] : []);
  const workIds = hasCqlSort ? orderedIds : orderPublicLibraryWorkIds(orderedIds, sort);
  const books = await loadPublicLibraryBooks({}, true, undefined, workIds);

  return { books, page, pageSize: safePageSize, total, totalPages };
}

export async function getPublicLibraryBook(workId: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(workId)) return null;
  const books = await getCachedPublicLibraryBook(workId);
  return books[0] ?? null;
}

export async function getPublicLibraryModsRecord(workId: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(workId)) return null;
  const books = await getCachedPublicLibraryModsRecord(workId);
  return books[0] ?? null;
}

export async function getPublicLibraryBookBySlimsP2pId(numericId: string) {
  if (!/^\d{1,16}$/.test(numericId)) return null;
  return getCachedPublicLibraryBookBySlimsP2pId(numericId);
}

export async function listPublicLibraryBooksForOaiPmh(workId?: string) {
  if (workId) return loadPublicLibraryBooks({}, true, workId, undefined, true, 1);
  return getCachedOaiPmhBooks();
}

export async function listPublicLibraryOaiPmhPage(pageRequest: OaiPmhPageRequest) {
  const supabase = createServiceRoleClient();
  const { data, error } = await (supabase as any).rpc('library_oai_pmh_page', {
    p_from: pageRequest.from,
    p_until: pageRequest.until,
    p_offset: pageRequest.offset,
    p_limit: 100,
  });
  if (error) throw new Error('Falha ao consultar a página OAI-PMH do catálogo.');
  const rows = (data ?? []) as Array<{ obra_id: string | null; total_count: number | string }>;
  const total = Number(rows[0]?.total_count ?? 0);
  const workIds = rows.flatMap((row) => row.obra_id ? [row.obra_id] : []);
  const books = workIds.length ? await loadPublicLibraryBooks({}, true, undefined, workIds, true, 100) : [];
  return { books, total, offset: pageRequest.offset };
}

export async function getPublicLibraryOaiIdentifyMetadata() {
  return getCachedOaiPmhIdentifyMetadata();
}

export async function listPublicLibraryBooksForRss() {
  return getCachedRssBooks();
}

export type FeaturedPublicLibraryBook = Pick<PublicLibraryBook, 'id' | 'titulo' | 'autor' | 'capa_url'>;

async function loadFeaturedPublicLibraryBooks(limit: number): Promise<FeaturedPublicLibraryBook[]> {
  try {
    const supabase = createServiceRoleClient();
    const { data, error } = await supabase.from('obras')
      .select('id,titulo,autor,capa_url,ativo,livro:catalogo_livros!inner(ativo,opac_visivel,destaque_opac)')
      .eq('ativo', true)
      .eq('livro.ativo', true)
      .eq('livro.opac_visivel', true)
      .eq('livro.destaque_opac', true)
      .order('titulo', { ascending: true })
      .limit(limit);
    if (error) return [];
    return (data ?? []).map((row) => ({ id: row.id, titulo: row.titulo, autor: row.autor, capa_url: row.capa_url }));
  } catch {
    return [];
  }
}

export async function listFeaturedPublicLibraryBooks(limit = 6) {
  return loadFeaturedPublicLibraryBooks(Math.max(1, Math.min(Math.floor(limit) || 6, 12)));
}

export function countAvailableLibraryCopies(book: PublicLibraryBook) {
  return book.exemplares.filter((exemplar) => exemplar.situacao_config
    ? exemplar.situacao_config.ativo && !exemplar.situacao_config.impede_emprestimo && !exemplar.situacao_config.controlado_circulacao
    : exemplar.situacao === "disponivel").length;
}
