import { describe, expect, it } from 'vitest';
import { BibliotecaCsvLimitError, escapeBibliotecaCsvCell, parseBibliotecaCsv, serializeBibliotecaCsv, serializeBibliotecaCsvBounded, validateBibliotecaImportCsv, validateExemplarImportCsv } from '@/lib/biblioteca/csv';

describe('exportação CSV do catálogo', () => {
  it('escapa aspas e separadores sem quebrar a célula', () => {
    expect(escapeBibliotecaCsvCell('Livro, "QA"')).toBe('"Livro, ""QA"""');
  });

  it.each(['=1+1', '+SUM(A1:A2)', '-1+2', '@command', '\tvalor'])('neutraliza fórmula de planilha iniciada por %s', (value) => {
    expect(escapeBibliotecaCsvCell(value)).toBe(`"'${value}"`);
  });

  it.each(['  =1+1', '\u00a0+SUM(A1:A2)', '\u0000@command', '\n-1+2'])('neutraliza fórmula precedida por espaços ou controles', (value) => {
    expect(escapeBibliotecaCsvCell(value)).toBe(`"'${value}"`);
  });

  it('gera CSV UTF-8 com BOM e finais de linha CRLF', () => {
    expect(serializeBibliotecaCsv([['titulo', 'autor'], ['Livro', 'Equipe QA']]))
      .toBe('\uFEFF"titulo","autor"\r\n"Livro","Equipe QA"');
  });

  it('limita linhas e bytes sem quebrar BOM, separadores ou escaping', () => {
    expect(serializeBibliotecaCsvBounded([['a', 'b'], ['um', 'dois']], { delimiter: ';' }))
      .toBe('\uFEFF"a";"b"\r\n"um";"dois"');
    expect(() => serializeBibliotecaCsvBounded([['a'], ['b']], { maxRows: 1 })).toThrow(BibliotecaCsvLimitError);
    expect(() => serializeBibliotecaCsvBounded([['x'.repeat(100)]], { maxBytes: 32 })).toThrow(BibliotecaCsvLimitError);
    expect(() => serializeBibliotecaCsvBounded([['x'.repeat(1_000_001)]])).toThrow(BibliotecaCsvLimitError);
  });

  it('lê o CSV exportado preservando vírgulas, aspas, BOM e linhas CRLF', () => {
    const csv = serializeBibliotecaCsv([['titulo', 'autores', 'editora', 'isbn', 'assunto', 'sinopse', 'publico'], ['Livro, "QA"', 'Equipe', 'Editora', '', 'Assunto', 'Texto\ncom linha', 'Adulto']]);
    expect(parseBibliotecaCsv(csv)[1]).toEqual(['Livro, "QA"', 'Equipe', 'Editora', '', 'Assunto', 'Texto\ncom linha', 'Adulto']);
  });

  it('valida campos obrigatórios e rejeita identidade repetida no arquivo', () => {
    const header = 'titulo,autores,editora,isbn,assunto,sinopse,publico\r\n';
    expect(validateBibliotecaImportCsv(`${header}Obra,Autora,,,,,`)).toHaveLength(1);
    expect(() => validateBibliotecaImportCsv(`${header}Obra,Autora,,,,,\r\nObra,Autora,,,,,`)).toThrow('Obras repetidas');
    expect(() => validateBibliotecaImportCsv('titulo,autores\r\nObra,Autora')).toThrow('Cabeçalho inválido');
  });

  it('preserva múltiplos papéis, autoridades complementares e identificadores do CSV exportado', () => {
    const headers = 'livro_id,titulo,autores,editora,isbn,assunto,sinopse,publico,tipo_material,colecao,idioma,serie,identificadores_alternativos,codigos_exemplares';
    const row = 'id-ignorado,Obra QA,"autor: Pessoa Um | tradutor: Pessoa Dois",Editora QA,9780000000128,Espiritismo,Resumo,Público,Livro,Coleção QA,Português,Série QA,"doi:https://doi.org/10.1234/qa | oclc:987654321",EX-1';
    const [record] = validateBibliotecaImportCsv(`${headers}\r\n${row}`);
    expect(record).toMatchObject({
      autor: 'Pessoa Um', tipo_material: 'Livro', colecao: 'Coleção QA', idioma: 'Português', serie: 'Série QA',
      autores: [{ nome: 'Pessoa Um', papel: 'autor', ordem: 1 }, { nome: 'Pessoa Dois', papel: 'tradutor', ordem: 2 }],
      identificadores: [{ tipo: 'doi', valor: 'https://doi.org/10.1234/qa' }, { tipo: 'oclc', valor: '987654321' }],
    });
    expect(record).not.toHaveProperty('livro_id');
    expect(record).not.toHaveProperty('codigos_exemplares');
  });

  it('preserva capas de fontes públicas permitidas e rejeita URLs locais ou sem HTTPS', () => {
    const headers = 'titulo,autores,editora,isbn,assunto,sinopse,capa_url,publico';
    const [cover] = validateBibliotecaImportCsv(`${headers}\r\nObra QA,Equipe,,,,,https://covers.openlibrary.org/b/id/12345-M.jpg,`);
    expect(cover.capa_url).toBe('https://covers.openlibrary.org/b/id/12345-M.jpg');
    const [brandCover] = validateBibliotecaImportCsv(`${headers}\r\nObra QA,Equipe,,,,,/brand/capa-qa.png,`);
    expect(brandCover.capa_url).toBe('/brand/capa-qa.png');
    expect(() => validateBibliotecaImportCsv(`${headers}\r\nObra QA,Equipe,,,,,http://covers.openlibrary.org/b/id/1-M.jpg,`)).toThrow('capa_url');
    expect(() => validateBibliotecaImportCsv(`${headers}\r\nObra QA,Equipe,,,,,https://example.org/capa.jpg,`)).toThrow('capa_url');
  });

  it('importa campos bibliográficos personalizados exportados como JSON', () => {
    const headers = 'livro_id,titulo,autores,editora,isbn,assunto,sinopse,publico,tipo_material,colecao,idioma,serie,identificadores_alternativos,codigos_exemplares,campos_personalizados,edicao,ano_publicacao,descricao_fisica,local_publicacao,classificacao,numero_chamada';
    const fields = JSON.stringify({ 'Coleção interna': 'Acervo, edição "QA"', 'Ano de catalogação': '2026' });
    const csv = serializeBibliotecaCsv([headers.split(','), ['ignored', 'Obra QA', 'Equipe', 'Editora', '', 'Assunto', 'Resumo', 'Adulto', 'Livro', '', '', '', '', '', fields, '2ª edição', '1984', '256 páginas; 21 cm', 'Rio de Janeiro', '133.9', 'K18 e.2']]);
    const [record] = validateBibliotecaImportCsv(csv);
    expect(record.campos_personalizados).toEqual({ 'Coleção interna': 'Acervo, edição "QA"', 'Ano de catalogação': '2026' });
    expect(record).toMatchObject({ edicao: '2ª edição', ano_publicacao: 1984, descricao_fisica: '256 páginas; 21 cm', local_publicacao: 'Rio de Janeiro', classificacao: '133.9', numero_chamada: 'K18 e.2' });
    expect(record).not.toHaveProperty('livro_id');
  });

  it('rejeita ano editorial inválido e campos acima do limite', () => {
    const headers = 'titulo,autores,editora,isbn,assunto,sinopse,publico,edicao,ano_publicacao,descricao_fisica,local_publicacao'.split(',');
    const csv = (edition: string, year: string, description: string) => serializeBibliotecaCsv([headers, ['Obra QA', 'Equipe', '', '', '', '', '', edition, year, description]]);
    expect(() => validateBibliotecaImportCsv(csv('', '0999', ''))).toThrow('ano de publicação fora do intervalo');
    expect(() => validateBibliotecaImportCsv(csv('E'.repeat(81), '', ''))).toThrow('Edição aceita até 80 caracteres');
    expect(() => validateBibliotecaImportCsv(serializeBibliotecaCsv([headers, ['Obra QA', 'Equipe', '', '', '', '', '', '', '', 'D'.repeat(241), '']]))).toThrow('descrição física até 240');
    expect(() => validateBibliotecaImportCsv(serializeBibliotecaCsv([headers, ['Obra QA', 'Equipe', '', '', '', '', '', '', '', '', 'L'.repeat(161)]]))).toThrow('local de publicação até 160');
  });

  it('rejeita JSON ou valores personalizados fora dos limites', () => {
    const headers = 'titulo,autores,editora,isbn,assunto,sinopse,publico,campos_personalizados'.split(',');
    const makeCsv = (custom: string) => serializeBibliotecaCsv([headers, ['Obra', 'Equipe', '', '', '', '', '', custom]]);
    expect(() => validateBibliotecaImportCsv(makeCsv('not-json'))).toThrow('JSON válido');
    expect(() => validateBibliotecaImportCsv(makeCsv(JSON.stringify({ 'Campo longo': 'x'.repeat(1001) })))).toThrow('valor de campo personalizado inválido');
  });

  it('valida códigos únicos e impede copiar estado de empréstimo sem vínculo', () => {
    const header = 'codigo_exemplar,obra_id,titulo,autor,isbn,situacao,conservacao,localizacao,origem\r\n';
    expect(validateExemplarImportCsv(`${header}IMP-001,,Obra,Autora,,disponivel,Boa,Estante,acervo`)).toHaveLength(1);
    expect(() => validateExemplarImportCsv(`${header}IMP-001,,Obra,Autora,,disponivel,Boa,Estante,acervo\r\nIMP-001,,Obra,Autora,,disponivel,Boa,Estante,acervo`)).toThrow('Códigos de exemplar repetidos');
    expect(() => validateExemplarImportCsv(`${header}IMP-002,,Obra,Autora,,emprestado,Boa,Estante,acervo`)).toThrow('exige vínculo de circulação');
    expect(validateExemplarImportCsv(`${header}IMP-003,,Obra,Autora,,em_reparo,Regular,Estante,acervo`, ['disponivel', 'em_reparo'])).toHaveLength(1);
    expect(() => validateExemplarImportCsv(`${header}IMP-004,,Obra,Autora,,inativa,Boa,Estante,acervo`, ['disponivel', 'em_reparo'])).toThrow('situação "inativa"');
  });

  it('valida e importa metadados opcionais de aquisição do exemplar', () => {
    const headers = 'codigo_exemplar,titulo,autor,isbn,situacao,conservacao,localizacao,origem,fornecedor,numero_pedido,data_pedido,data_recebimento,numero_fatura,data_fatura,preco_aquisicao';
    const csv = serializeBibliotecaCsv([headers.split(','), ['QA-002', 'Obra QA', 'Equipe', '', 'disponivel', 'Boa', 'Estante', 'compra', 'Distribuidora QA', 'PED-1', '2026-12-01', '2026-12-05', 'NF-1', '2026-12-03', '42,50']]);
    expect(validateExemplarImportCsv(csv)[0]).toMatchObject({ fornecedor: 'Distribuidora QA', numero_pedido: 'PED-1', data_pedido: '2026-12-01', data_recebimento: '2026-12-05', numero_fatura: 'NF-1', data_fatura: '2026-12-03', preco_aquisicao: 42.5 });
    const invalid = serializeBibliotecaCsv([headers.split(','), ['QA-003', 'Obra QA', 'Equipe', '', 'disponivel', '', '', 'compra', '', '', '2026-12-05', '2026-12-04', '', '', '1.00']]);
    expect(() => validateExemplarImportCsv(invalid)).toThrow('recebimento não pode ocorrer antes do pedido');
  });
});
