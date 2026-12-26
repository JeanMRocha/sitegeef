import { describe, expect, it } from 'vitest';
import {
  deveSincronizarNome,
  nomeDoPerfilProvedor,
  nomeEhAutomatico,
  nomeExibicaoAutor,
} from '@/lib/pessoa-nome';

describe('nome da pessoa como fonte única do autor (E5)', () => {
  it('lê o nome do perfil Google (full_name/name), não do prefixo', () => {
    expect(nomeDoPerfilProvedor({ full_name: 'Jean Moraes Rocha' })).toBe(
      'Jean Moraes Rocha',
    );
    expect(nomeDoPerfilProvedor({ name: 'GEEF' })).toBe('GEEF');
    expect(nomeDoPerfilProvedor({})).toBeNull();
    expect(nomeDoPerfilProvedor(null)).toBeNull();
  });

  it('prefixo do e-mail é nome automático, não nome de verdade', () => {
    expect(nomeEhAutomatico({ nome: 'app.jmr', email: 'app.jmr@gmail.com' })).toBe(true);
    expect(
      nomeEhAutomatico({ nome: 'contatogeef', email: 'contatogeef@gmail.com' }),
    ).toBe(true);
    expect(nomeEhAutomatico({ nome: null, email: 'a@b.com' })).toBe(true);
    expect(nomeEhAutomatico({ nome: 'Jean', email: 'app.jmr@gmail.com' })).toBe(false);
  });

  it('login sincroniza só quando o cadastro ainda não tem nome de verdade', () => {
    expect(
      deveSincronizarNome({ nome: 'app.jmr', email: 'app.jmr@gmail.com' }, 'Jean'),
    ).toBe(true);
    expect(
      deveSincronizarNome(
        { nome: 'contatogeef', email: 'contatogeef@gmail.com' },
        'GEEF',
      ),
    ).toBe(true);
    expect(deveSincronizarNome({ nome: null, email: 'a@b.com' }, 'Ana')).toBe(true);
  });

  it('nome editado manualmente nunca é sobrescrito pelo perfil', () => {
    expect(
      deveSincronizarNome({ nome: 'Jean', email: 'app.jmr@gmail.com' }, 'Jean Moraes Rocha'),
    ).toBe(false);
    expect(
      deveSincronizarNome({ nome: 'GEEF', email: 'contatogeef@gmail.com' }, 'Outro Nome'),
    ).toBe(false);
    expect(deveSincronizarNome({ nome: 'Jean', email: 'app.jmr@gmail.com' }, null)).toBe(
      false,
    );
  });

  it('renomear o cadastro muda a exibição do autor (select e detalhe)', () => {
    const antes = { nome: 'contatogeef', email: 'contatogeef@gmail.com' };
    const depois = { nome: 'GEEF', email: 'contatogeef@gmail.com' };
    expect(nomeExibicaoAutor(depois)).toBe('GEEF');
    expect(nomeExibicaoAutor(antes)).not.toBe('contatogeef');
  });

  it('sem nome de verdade, exibição sinaliza perfil incompleto', () => {
    expect(nomeExibicaoAutor({ nome: 'app.jmr', email: 'app.jmr@gmail.com' })).toMatch(
      /perfil incompleto/i,
    );
    expect(nomeExibicaoAutor({ nome: null, email: 'a@b.com' })).toMatch(
      /perfil incompleto/i,
    );
    expect(nomeExibicaoAutor(null)).toMatch(/perfil incompleto/i);
  });
});
