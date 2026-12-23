import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { countAvailableLibraryCopies, getPublicLibraryBook } from '@/lib/biblioteca/public-biblioteca';
import { getPublicBookCoverUrl } from '@/lib/biblioteca/public-cover';
import { serializeBookJsonLd } from '@/lib/biblioteca/public-metadata';
import { createReaderReservation } from '../../actions';

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const book = await getPublicLibraryBook(id);
  if (!book) return { title: 'Livro não encontrado | Biblioteca GEEF' };
  return {
    title: `${book.titulo} | Biblioteca GEEF`,
    description: book.sinopse || `Consulte os dados bibliográficos de ${book.titulo} no acervo da Biblioteca GEEF.`,
  };
}

export default async function BibliotecaLivroPage({ params }: Props) {
  const { id } = await params;
  const book = await getPublicLibraryBook(id);
  if (!book) notFound();
  const catalog = book.livro[0];
  const available = countAvailableLibraryCopies(book);
  const coverUrl = getPublicBookCoverUrl(book.capa_url);
  const metadata = [
    ['Editora', book.editora],
    ['Edição', catalog?.edicao],
    ['Ano de publicação', catalog?.ano_publicacao],
    ['Local de publicação', catalog?.local_publicacao],
    ['Idioma', catalog?.idioma],
    ['Série', catalog?.serie],
    ['Descrição física', catalog?.descricao_fisica],
    ['Classificação', catalog?.classificacao],
    ['Número de chamada', catalog?.numero_chamada],
    ['ISBN', catalog?.isbn],
    ...((catalog?.identificadores ?? []).map((identifier) => [identifier.tipo.toUpperCase(), identifier.valor] as [string, string])),
  ].filter((entry): entry is [string, string | number] => entry[1] !== null && entry[1] !== undefined && entry[1] !== '');

  return (
    <main className="public-page public-page--animated biblioteca-books-page">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeBookJsonLd(book) }} />
      <section className="content-hero biblioteca-books-hero">
        <div className="content-hero-body">
          <div className="content-copy">
            <p className="eyebrow">Biblioteca · Detalhes do acervo</p>
            <h1>{book.titulo}</h1>
            {book.autor && <p className="content-summary">{book.autor}</p>}
          </div>
          <div className="module-grid align-start">
            <Link href={`/api/biblioteca/mods/${book.id}`} className="button button-secondary" download={`biblioteca-${book.id}.mods.xml`}>Ficha MODS XML</Link>
            <Link href="/biblioteca/livros" className="button button-secondary">Voltar ao catálogo</Link>
          </div>
        </div>
      </section>

      <section className="content-card">
        {coverUrl && <Image src={coverUrl} alt={`Capa de ${book.titulo}`} width={360} height={500} sizes="(max-width: 680px) 80vw, 360px" referrerPolicy="no-referrer" className="biblioteca-book-detail-cover" />}
        <div className="biblioteca-book-meta">
          {book.assuntos.map((subject) => <span key={subject.id}>{subject.nome}</span>)}
          {book.categoria && <span>{book.categoria}</span>}
          {book.marcadores.map((marker) => marker.url
            ? <a key={marker.id} href={marker.url} target="_blank" rel="noreferrer">{marker.nome}</a>
            : <span key={marker.id}>{marker.nome}</span>)}
        </div>
        {book.sinopse && <p className="biblioteca-book-summary">{book.sinopse}</p>}
        {metadata.length > 0 && (
          <dl className="biblioteca-book-detail-metadata">
            {metadata.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
          </dl>
        )}
        {book.campos_personalizados.length > 0 && (
          <dl className="biblioteca-book-detail-metadata">
            {book.campos_personalizados.map((field) => <div key={field.id}><dt>{field.nome}</dt><dd>{field.tipo === 'booleano' ? field.valor === 'true' ? 'Sim' : 'Não' : field.valor}</dd></div>)}
          </dl>
        )}
        {book.documentos_digitais.length > 0 && (
          <div className="biblioteca-book-digital"><h2>Documentos públicos</h2><ul>{book.documentos_digitais.map((document) => (
            <li key={document.id}><a href={`/api/biblioteca/documentos/${document.id}`}>{document.titulo}</a></li>
          ))}</ul></div>
        )}
        <div className="biblioteca-book-detail-actions">
          <p>{available > 0 ? `${available} exemplar${available === 1 ? '' : 'es'} disponível${available === 1 ? '' : 'is'}` : 'Nenhum exemplar disponível no momento'}</p>
          <form action={async () => {
            'use server';
            await createReaderReservation(book.id);
          }}>
            <button type="submit" className="button button-primary">Reservar</button>
          </form>
        </div>
      </section>
    </main>
  );
}
