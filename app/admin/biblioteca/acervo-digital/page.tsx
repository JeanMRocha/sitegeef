import { createClient } from '@/lib/supabase/server';
import { DigitalLibraryManager } from './manager';

export const metadata = { title: 'Acervo digital - Biblioteca GEEF' };

export default async function AcervoDigitalPage() {
  const supabase = await createClient();
  const [workResult, documentResult] = await Promise.all([
    supabase.from('obras').select('livro_id,titulo').eq('ativo', true).order('titulo').limit(1000),
    supabase.from('biblioteca_acervo_digital').select('id,livro_id,titulo,nome_arquivo,tamanho_bytes,visibilidade,publicado,ativo,criado_em,livro:catalogo_livros(titulo)').order('criado_em', { ascending: false }).limit(1000),
  ]);
  return <DigitalLibraryManager works={workResult.data ?? []} documents={documentResult.data ?? []} loadError={Boolean(workResult.error || documentResult.error)} />;
}
