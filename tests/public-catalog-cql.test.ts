import { describe, expect, it } from 'vitest';
import { parsePublicCatalogCql, parsePublicCatalogCqlQuery, PublicCatalogCqlError } from '@/lib/biblioteca/public-cql';

describe('consulta CQL do catálogo público', () => {
  it('aceita índices bibliográficos e aliases conhecidos', () => {
    expect(parsePublicCatalogCql('dc.title = "O livro"')).toEqual({ type: 'term', field: 'title', value: 'O livro' });
    expect(parsePublicCatalogCql('bath.isbn=9780000000001')).toEqual({ type: 'term', field: 'isbn', value: '9780000000001' });
    expect(parsePublicCatalogCql('anywhere = espiritismo')).toEqual({ type: 'term', field: 'anywhere', value: 'espiritismo' });
    expect(parsePublicCatalogCql('espiritismo')).toEqual({ type: 'term', field: 'anywhere', value: 'espiritismo' });
    expect(parsePublicCatalogCql('"doutrina espírita"')).toEqual({ type: 'term', field: 'anywhere', value: 'doutrina espírita' });
  });

  it('resolve aliases e índices de context sets atribuídos dentro da consulta', () => {
    expect(parsePublicCatalogCql('>bib="info:srw/cql-context-set/1/dc-v1.1" bib.title = Kardec')).toEqual({
      type: 'term', field: 'title', value: 'Kardec',
    });
    expect(parsePublicCatalogCql('>dc="info:srw/context-sets/1/dc-v1.1" dc.title = Kardec')).toEqual({
      type: 'term', field: 'title', value: 'Kardec',
    });
    expect(parsePublicCatalogCql('>bath="http://zing.z3950.org/cql/bath/2.0/" bath.isbn = 9780000000001')).toEqual({
      type: 'term', field: 'isbn', value: '9780000000001',
    });
    expect(parsePublicCatalogCql('>="info:srw/cql-context-set/1/dc-v1.1" title = Kardec')).toEqual({
      type: 'term', field: 'title', value: 'Kardec',
    });
    expect(parsePublicCatalogCql('>="http://zing.z3950.org/cql/bath/2.0/" isbn = 9780000000001')).toEqual({
      type: 'term', field: 'isbn', value: '9780000000001',
    });
    expect(parsePublicCatalogCqlQuery('>d="info:srw/cql-context-set/1/dc-v1.1" Kardec sortBy d.title/sort.descending')).toEqual({
      ast: { type: 'term', field: 'anywhere', value: 'Kardec' },
      sort: [{ field: 'title', direction: 'desc' }],
    });
  });

  it('resolve índices bibliográficos do context set bib para os campos locais allowlisted', () => {
    const bibUri = 'info:srw/cql-context-set/1/bib-v1';
    expect(parsePublicCatalogCql(`>bib="${bibUri}" bib.titleAlternative = "O livro"`)).toEqual({
      type: 'term', field: 'title', value: 'O livro',
    });
    expect(parsePublicCatalogCql(`>b="${bibUri}" b.namePersonalFamily = "Kardec"`)).toEqual({
      type: 'term', field: 'author', value: 'Kardec',
    });
    expect(parsePublicCatalogCql(`>="${bibUri}" subjectOccupation = filosofia`)).toEqual({
      type: 'term', field: 'subject', value: 'filosofia',
    });
    expect(parsePublicCatalogCql(`>bib="${bibUri}" bib.dateIssued = 1984`)).toEqual({
      type: 'term', field: 'publication_year', value: '1984',
    });
    expect(parsePublicCatalogCql(`>bib="${bibUri}" bib.edition = "2a edicao"`)).toEqual({
      type: 'term', field: 'edition', value: '2a edicao',
    });
    expect(parsePublicCatalogCql(`>bib="${bibUri}" bib.classification = 133.9`)).toEqual({
      type: 'term', field: 'classification', value: '133.9',
    });
    expect(parsePublicCatalogCql(`>bib="${bibUri}" bib.originPlace = London`)).toEqual({
      type: 'term', field: 'publication_place', value: 'London',
    });
    expect(parsePublicCatalogCql('dc.type = livro')).toEqual({
      type: 'term', field: 'resource_type', value: 'livro',
    });
    expect(() => parsePublicCatalogCql(`>bib="${bibUri}" bib.genre = romance`)).toThrow('Campo CQL não suportado');
  });

  it('avalia AND, OR e NOT da esquerda para a direita e permite agrupamento', () => {
    expect(parsePublicCatalogCql('title = kardec OR author = kardec AND subject = doutrina')).toEqual({
      type: 'and',
      left: {
        type: 'or',
        left: { type: 'term', field: 'title', value: 'kardec' },
        right: { type: 'term', field: 'author', value: 'kardec' },
      },
      right: { type: 'term', field: 'subject', value: 'doutrina' },
    });
    expect(parsePublicCatalogCql('(title = kardec OR author = kardec) AND subject = doutrina')).toEqual({
      type: 'and',
      left: {
        type: 'or',
        left: { type: 'term', field: 'title', value: 'kardec' },
        right: { type: 'term', field: 'author', value: 'kardec' },
      },
      right: { type: 'term', field: 'subject', value: 'doutrina' },
    });
  });

  it('trata NOT binário como exclusão à direita', () => {
    expect(parsePublicCatalogCql('subject = romance NOT subject = infantil')).toEqual({
      type: 'and',
      left: { type: 'term', field: 'subject', value: 'romance' },
      right: { type: 'not', expression: { type: 'term', field: 'subject', value: 'infantil' } },
    });
  });

  it('expande as relações CQL any e all em busca indexada por termo', () => {
    expect(parsePublicCatalogCql('title any "kardec caridade"')).toEqual({
      type: 'or',
      left: { type: 'term', field: 'title', value: 'kardec' },
      right: { type: 'term', field: 'title', value: 'caridade' },
    });
    expect(parsePublicCatalogCql('dc.title cql.all "kardec caridade"')).toEqual({
      type: 'and',
      left: { type: 'term', field: 'title', value: 'kardec' },
      right: { type: 'term', field: 'title', value: 'caridade' },
    });
  });

  it('preserva all/windowSize como busca de palavras na mesma janela', () => {
    expect(parsePublicCatalogCql('title all/windowSize=6 "cat hat rat"')).toEqual({
      type: 'allWindow', field: 'title', values: ['cat', 'hat', 'rat'], windowSize: 6,
    });
    expect(parsePublicCatalogCql('dc.title cql.all/windowSize=2 "QA CQL"')).toEqual({
      type: 'allWindow', field: 'title', values: ['QA', 'CQL'], windowSize: 2,
    });
    expect(parsePublicCatalogCql('title all / windowSize = 2 "QA CQL"')).toEqual({
      type: 'allWindow', field: 'title', values: ['QA', 'CQL'], windowSize: 2,
    });
  });

  it('interpreta adj como sequência de palavras adjacentes e ordenadas', () => {
    expect(parsePublicCatalogCql('title adj "lord of the flies"')).toEqual({
      type: 'adjacent', field: 'title', values: ['lord', 'of', 'the', 'flies'],
    });
    expect(parsePublicCatalogCql('dc.title cql.adj "QA CQL"')).toEqual({
      type: 'adjacent', field: 'title', values: ['QA', 'CQL'],
    });
  });

  it('preserva exact como igualdade integral do valor e aceita o alias cql.exact', () => {
    expect(parsePublicCatalogCql('title exact "O Livro"')).toEqual({
      type: 'term', field: 'title', value: 'O Livro', relation: 'exact',
    });
    expect(parsePublicCatalogCql('dc.subject cql.exact "Filosofia e religião"')).toEqual({
      type: 'term', field: 'subject', value: 'Filosofia e religião', relation: 'exact',
    });
    expect(parsePublicCatalogCql('dc.title == "O Livro"')).toEqual({
      type: 'term', field: 'title', value: 'O Livro', relation: 'exact',
    });
    expect(parsePublicCatalogCql('dc.title =/string "O Livro"')).toEqual({
      type: 'term', field: 'title', value: 'O Livro', relation: 'exact',
    });
    expect(parsePublicCatalogCql('dc.title = / string "O Livro"')).toEqual({
      type: 'term', field: 'title', value: 'O Livro', relation: 'exact',
    });
  });

  it('interpreta proximidade de palavras com distância, ordem e defaults CQL', () => {
    expect(parsePublicCatalogCql('title = raven prox/unit=word/distance>3/ordered title = crow')).toEqual({
      type: 'prox',
      left: { type: 'term', field: 'title', value: 'raven' },
      right: { type: 'term', field: 'title', value: 'crow' },
      distance: { comparison: '>', value: 3 },
      ordered: true,
    });
    expect(parsePublicCatalogCql('author = Kardec cql.prox author = obra')).toMatchObject({
      type: 'prox', distance: { comparison: '<=', value: 1 }, ordered: false,
    });
  });

  it('interpreta sortBy para o índice de título e direções allowlisted', () => {
    expect(parsePublicCatalogCqlQuery('title = kardec sortBy title')).toEqual({
      ast: { type: 'term', field: 'title', value: 'kardec' },
      sort: [{ field: 'title', direction: 'asc' }],
    });
    expect(parsePublicCatalogCqlQuery('kardec sortBy dc.title/sort.descending')).toEqual({
      ast: { type: 'term', field: 'anywhere', value: 'kardec' },
      sort: [{ field: 'title', direction: 'desc' }],
    });
    expect(parsePublicCatalogCqlQuery('kardec sortBy publisher/sort.descending,author/sort.ascending,title')).toEqual({
      ast: { type: 'term', field: 'anywhere', value: 'kardec' },
      sort: [
        { field: 'publisher', direction: 'desc' },
        { field: 'author', direction: 'asc' },
        { field: 'title', direction: 'asc' },
      ],
    });
    expect(parsePublicCatalogCqlQuery('kardec sortBy dc.language/sort.descending,series/sort.ascending')).toEqual({
      ast: { type: 'term', field: 'anywhere', value: 'kardec' },
      sort: [
        { field: 'language', direction: 'desc' },
        { field: 'series', direction: 'asc' },
      ],
    });
  });

  it('preserva aspas escapadas e valores com pontuação', () => {
    expect(parsePublicCatalogCql(String.raw`title = "A \"grande\" obra: edição 2"`)).toMatchObject({ value: 'A "grande" obra: edição 2' });
  });

  it('remove a barra de escape antes de qualquer caractere dentro de frase CQL', () => {
    expect(parsePublicCatalogCql(String.raw`title = "A \q \"obra\" \\ x"`)).toEqual({
      type: 'term', field: 'title', value: 'A q "obra" \\ x',
    });
  });

  it('rejeita barra invertida sem caractere seguinte dentro de frase', () => {
    expect(() => parsePublicCatalogCql('title = "obra' + '\\')).toThrow('A barra invertida final precisa escapar um caractere');
  });

  it.each([
    '', 'title kardec', 'title =', 'unknown = value', 'title = "sem fim',
    '(title = kardec', 'title = kardec)', 'title = a XOR author = b',
    'title proximity kardec', 'title any "a b c d e f g h i"',
    'title = a prox/unit=sentence title = b', 'title = a prox/distance<=21 title = b',
    'title = a prox/ordered/unordered title = b', 'title = a prox/distance=1/distance=2 title = b',
    'title = a prox/ title = b', 'title = a prox//ordered title = b',
    'title = a prox title = "two words"', 'title = a prox author = b', 'title exact a prox title = b',
    'title = a-b prox title = c',
    'title =/word "a b"',
    'title any/windowSize=3 "a b"', 'title all/windowSize "a b"',
    'title all/windowSize=x "a b"', 'title all/windowSize=0 "a b"',
    'title all/windowSize=21 "a b"', 'title all/windowSize=2 "single"',
    'title all/windowSize=2 "a b-c"', 'title all/windowSize=2/windowSize=3 "a b"',
    'title adj "a b-c"',
    'title = kardec sortBy issued', 'title = kardec sortBy title/sort.random',
    'title = kardec sortBy title,dc.title', 'title = kardec sortBy title,author,publisher,subject',
    'title = kardec sortBy language,dc.language',
    'sortBy',
    '>dc="https://unknown.example/context" dc.title = Kardec',
    '>dc="http://zing.z3950.org/cql/bath/2.0/" dc.title = Kardec',
    '>bath="http://zing.z3950.org/cql/bath/2.0/" bath.standardIdentifier = 9780000000001',
    '>cql="info:srw/context-sets/1/dc-v1.1" title = Kardec',
    '>dc="info:srw/cql-context-set/1/dc-v1.1" >dc="info:srw/cql-context-set/1/dc-v1.1" title = Kardec',
    '>dc="info:srw/cql-context-set/1/dc-v1.1" unknown.title = Kardec',
    '>dc="info:srw/cql-context-set/1/dc-v1.1"',
    'title = ' + 'x'.repeat(121), 'title = ' + 'x'.repeat(501),
    Array.from({ length: 9 }, (_, i) => `title = t${i}`).join(' AND '),
  ])('rejeita consulta inválida ou acima do limite: %s', (query) => {
    expect(() => parsePublicCatalogCql(query)).toThrow(PublicCatalogCqlError);
  });
});
