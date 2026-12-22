import { describe, expect, it } from 'vitest';
import type { PublicLibraryBook } from '@/lib/biblioteca/public-biblioteca';
import { buildLibraryRssFeed, serializeBookJsonLd } from '@/lib/biblioteca/public-metadata';

const book: PublicLibraryBook = {
  id: '11111111-1111-4111-8111-111111111111',
  titulo: 'Livro <QA> & segurança',
  autor: 'Autora QA',
  editora: 'Editora QA',
  categoria: 'Estudo',
  sinopse: 'Resumo com <marcação> & conteúdo.',
  capa_url: null,
  publico: null,
  livro: [{ isbn: '9780000000001', idioma: 'pt-BR', serie: null, edicao: '2ª', ano_publicacao: 2024, descricao_fisica: null, local_publicacao: null, classificacao: null, numero_chamada: null, atualizado_em: '2026-12-20T10:00:00.000Z' }],
  exemplares: [],
  documentos_digitais: [{ id: 'doc-private', titulo: 'Documento interno', nome_arquivo: 'interno.pdf' }],
  assuntos: [{ id: 'subject-1', nome: 'Espiritismo & estudo', principal: true }],
  marcadores: [],
  campos_personalizados: [],
};

describe('metadados públicos do catálogo', () => {
  it('serializa Schema.org Book sem permitir fechamento do script', () => {
    const json = serializeBookJsonLd(book);
    const data = JSON.parse(json);
    expect(json).not.toContain('</script>');
    expect(data).toMatchObject({
      '@context': 'https://schema.org',
      '@type': 'Book',
      name: 'Livro <QA> & segurança',
      isbn: '9780000000001',
      author: { name: 'Autora QA' },
      keywords: ['Espiritismo & estudo'],
    });
    expect(json).not.toContain('Documento interno');
  });

  it('gera RSS 2.0 com XML escapado e links absolutos do catálogo público', () => {
    const feed = buildLibraryRssFeed([book], 'https://geef.example');
    expect(feed).toContain('<rss version="2.0">');
    expect(feed).toContain('<title>Livro &lt;QA&gt; &amp; segurança</title>');
    expect(feed).toContain('https://geef.example/biblioteca/livros/11111111-1111-4111-8111-111111111111');
    expect(feed).toContain('<category>Espiritismo &amp; estudo</category>');
    expect(feed).not.toContain('Documento interno');
  });
});
