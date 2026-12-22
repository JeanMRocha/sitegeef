import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import pg from 'pg';

const supabaseCli = process.platform === 'win32'
  ? path.resolve('node_modules/supabase/bin/supabase.exe')
  : 'npx';
const supabaseArgs = process.platform === 'win32'
  ? ['status', '--workdir', '.local-geef', '-o', 'env']
  : ['supabase', 'status', '--workdir', '.local-geef', '-o', 'env'];
const status = spawnSync(supabaseCli, supabaseArgs, { encoding: 'utf8', windowsHide: true });
if (status.error || status.status !== 0) throw new Error('Supabase local indisponível; concorrência do orçamento exige o Docker local ativo.');
const env = Object.fromEntries(status.stdout.split(/\r?\n/).flatMap((line) => {
  const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
  return match ? [[match[1], match[2].replace(/^"|"$/g, '')]] : [];
}));
const connectionString = env.DB_URL;
if (!connectionString) throw new Error('DB_URL local não foi fornecida pelo Supabase CLI.');
const databaseUrl = new URL(connectionString);
if (!['127.0.0.1', 'localhost', '::1'].includes(databaseUrl.hostname)) {
  throw new Error('QA interrompido: a conexão do banco não aponta para localhost.');
}

const { Client } = pg;
const admin = new Client({ connectionString, ssl: false });
const first = new Client({ connectionString, ssl: false });
const second = new Client({ connectionString, ssl: false });
const runId = randomUUID();
const ids = { budget: null, center: null, supplier: null, orders: [] };
let claims;
let previousFinanceConfig;
let previousMinimumQuotes;

async function beginAsAdmin(client) {
  await client.query('begin');
  await client.query('set local role authenticated');
  await client.query("select set_config('request.jwt.claims', $1, true)", [claims]);
}

async function assertBlockedUntilCommit(client, query, label) {
  let settled = false;
  let result;
  const pending = client.query(query).then(
    (value) => { settled = true; result = { value }; },
    (error) => { settled = true; result = { error }; },
  );
  await new Promise((resolve) => setTimeout(resolve, 200));
  if (settled) throw new Error(`${label}: a chamada concorrente terminou antes da liberação do orçamento.`);
  return { pending, readResult: () => result };
}

try {
  await Promise.all([admin.connect(), first.connect(), second.connect()]);
  const actor = await admin.query("select id from auth.users where email = 'fixture-admin@geef.local'");
  const work = await admin.query('select id from public.obras where ativo order by id limit 1');
  const expense = await admin.query("select id from public.plano_contas where tipo = 'despesa' and status = 'ativo' order by codigo limit 1");
  if (!actor.rows[0] || !work.rows[0]) throw new Error('Fixtures locais de administrador ou obra não foram encontradas.');
  claims = JSON.stringify({ sub: actor.rows[0].id, app_metadata: { site_role: 'administrador' } });
  const config = await admin.query('select conta_despesa_aquisicao_id, centro_custo_aquisicao_id from public.biblioteca_financeiro_configuracoes where id is true');
  previousFinanceConfig = config.rows[0] ?? null;
  const rules = await admin.query('select minimo_cotacoes_aquisicao from public.biblioteca_configuracoes where id is true');
  previousMinimumQuotes = rules.rows[0]?.minimo_cotacoes_aquisicao ?? 0;

  const center = await admin.query('insert into public.centros_custo (nome) values ($1) returning id', [`QA orçamento concorrente ${runId}`]);
  ids.center = center.rows[0].id;
  const supplier = await admin.query(
    'insert into public.biblioteca_fornecedores (nome, ativo) values ($1, true) returning id',
    [`QA orçamento concorrente ${runId}`],
  );
  ids.supplier = supplier.rows[0].id;

  await beginAsAdmin(first);
  await first.query('select public.finance_configure_biblioteca_aquisicoes($1, $2)', [
    expense.rows[0]?.id ?? null,
    ids.center,
  ]);
  await first.query('select public.biblioteca_definir_minimo_cotacoes_aquisicao(0)');
  const budget = await first.query(
    'select public.finance_orcamento_biblioteca_salvar(null, $1, current_date, current_date, 10, $2) as id',
    [`QA concorrência ${runId}`, ids.center],
  );
  ids.budget = budget.rows[0].id;
  for (let index = 0; index < 2; index += 1) {
    const order = await first.query('select public.biblioteca_pedido_aquisicao_criar($1, $2) as id', [
      ids.supplier,
      `Pedido concorrente ${index + 1} ${runId}`,
    ]);
    const orderId = order.rows[0].id;
    ids.orders.push(orderId);
    await first.query(
      'select public.biblioteca_pedido_aquisicao_adicionar_item($1, $2, 1, 7)',
      [orderId, work.rows[0].id],
    );
    await first.query('select public.biblioteca_pedido_aquisicao_transicionar($1, \'solicitar\')', [orderId]);
  }
  await first.query('commit');

  await beginAsAdmin(first);
  const firstApproval = await first.query(
    'select public.biblioteca_pedido_aquisicao_transicionar($1, \'aprovar\')',
    [ids.orders[0]],
  );
  if (firstApproval.rows[0]?.biblioteca_pedido_aquisicao_transicionar !== 'aprovado') {
    throw new Error('A primeira aprovação não reservou o orçamento.');
  }

  await beginAsAdmin(second);
  const competingApproval = await assertBlockedUntilCommit(
    second,
    { text: 'select public.biblioteca_pedido_aquisicao_transicionar($1, \'aprovar\')', values: [ids.orders[1]] },
    'Aprovações concorrentes de aquisição',
  );
  await first.query('commit');
  await competingApproval.pending;
  if (competingApproval.readResult()?.error?.code !== '23514') {
    throw new Error('A segunda aprovação ultrapassou o saldo ou terminou sem aguardar a reserva concorrente.');
  }
  await second.query('rollback');

  const finalState = await admin.query(
    `select
      (select status from public.biblioteca_pedidos_aquisicao where id = $1) as primeiro,
      (select status from public.biblioteca_pedidos_aquisicao where id = $2) as segundo,
      (select count(*) from public.financeiro_orcamento_compromissos where orcamento_id = $3) as compromissos,
      (select coalesce(sum(case when liberado_em is null then valor_total else valor_pago end), 0)
        from public.financeiro_orcamento_compromissos where orcamento_id = $3) as utilizado`,
    [ids.orders[0], ids.orders[1], ids.budget],
  );
  const state = finalState.rows[0];
  if (state.primeiro !== 'aprovado' || state.segundo !== 'solicitado'
    || Number(state.compromissos) !== 1 || Number(state.utilizado) !== 7) {
    throw new Error(`Estado de concorrência inesperado: ${JSON.stringify(state)}.`);
  }
  console.log('Concorrência do orçamento aprovada: duas aprovações de R$ 7 disputaram um teto de R$ 10; uma aguardou o lock e foi recusada, sem exceder o limite.');
} finally {
  for (const client of [first, second]) {
    try { await client.query('rollback'); } catch {}
  }
  try {
    await admin.query('begin');
    if (ids.orders.length) {
      await admin.query('delete from public.financeiro_orcamento_compromisso_eventos where pedido_aquisicao_id = any($1::uuid[])', [ids.orders]);
      await admin.query('delete from public.financeiro_orcamento_compromissos where pedido_aquisicao_id = any($1::uuid[])', [ids.orders]);
      await admin.query('delete from public.biblioteca_aquisicao_pagamentos where pedido_id = any($1::uuid[])', [ids.orders]);
      await admin.query('delete from public.biblioteca_pedido_aquisicao_eventos where pedido_id = any($1::uuid[])', [ids.orders]);
      await admin.query('delete from public.biblioteca_itens_pedido_aquisicao where pedido_id = any($1::uuid[])', [ids.orders]);
      await admin.query('delete from public.biblioteca_pedidos_aquisicao where id = any($1::uuid[])', [ids.orders]);
    }
    if (ids.budget) {
      await admin.query('delete from public.financeiro_orcamento_eventos where orcamento_id = $1', [ids.budget]);
      await admin.query('delete from public.financeiro_orcamentos where id = $1', [ids.budget]);
    }
    await admin.query('delete from public.biblioteca_fornecedores where id = $1', [ids.supplier]);
    await admin.query('delete from public.centros_custo where id = $1', [ids.center]);
    if (previousFinanceConfig) {
      await admin.query(
        'update public.biblioteca_financeiro_configuracoes set conta_despesa_aquisicao_id = $1, centro_custo_aquisicao_id = $2 where id is true',
        [previousFinanceConfig.conta_despesa_aquisicao_id, previousFinanceConfig.centro_custo_aquisicao_id],
      );
    } else {
      await admin.query('delete from public.biblioteca_financeiro_configuracoes where id is true');
    }
    await admin.query('update public.biblioteca_configuracoes set minimo_cotacoes_aquisicao = $1 where id is true', [previousMinimumQuotes]);
    await admin.query('commit');
  } catch (error) {
    try { await admin.query('rollback'); } catch {}
    throw error;
  } finally {
    await Promise.all([admin.end(), first.end(), second.end()]);
  }
}
