import { randomBytes } from 'node:crypto';
import pg from 'pg';
import { getLocalDatabaseUrl } from './supabase-local-database-url.mjs';

const key = randomBytes(32).toString('hex');
const pool = new pg.Pool({ connectionString: getLocalDatabaseUrl(), ssl: false, max: 32 });

try {
  const results = await Promise.all(Array.from({ length: 32 }, () =>
    pool.query('select permitido from public.biblioteca_tomar_cota_url_assinada($1)', [key]),
  ));
  const allowed = results.filter((result) => result.rows[0]?.permitido === true).length;
  const denied = results.length - allowed;
  if (allowed !== 20 || denied !== 12) {
    throw new Error(`Concorrência excedeu a cota: ${allowed} permitidas e ${denied} negadas.`);
  }
  console.log('Concorrência do limitador aprovada: 32 sessões simultâneas produziram exatamente 20 permissões e 12 bloqueios.');
} finally {
  await pool.query('delete from public.biblioteca_limite_urls_assinadas where chave_cliente_hash = $1', [key]);
  await pool.end();
}
