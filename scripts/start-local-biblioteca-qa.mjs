import { spawn, spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const statusCommand = process.platform === 'win32'
  ? spawnSync(process.env.ComSpec ?? 'cmd.exe', ['/d', '/s', '/c', 'npx supabase status --workdir .local-geef -o env'], {
    cwd: root,
    encoding: 'utf8',
    windowsHide: true,
  })
  : spawnSync('npx', ['supabase', 'status', '--workdir', '.local-geef', '-o', 'env'], {
    cwd: root,
    encoding: 'utf8',
    windowsHide: true,
  });
const status = statusCommand;

if (status.error || status.status !== 0) {
  throw new Error('Não foi possível consultar o Supabase local. Execute npm run db:local:start primeiro.');
}

const values = Object.fromEntries(status.stdout.split(/\r?\n/).flatMap((line) => {
  const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
  return match ? [[match[1], match[2].replace(/^"|"$/g, '')]] : [];
}));
const apiUrl = new URL(values.API_URL ?? '');
if (!['127.0.0.1', 'localhost', '::1'].includes(apiUrl.hostname)) {
  throw new Error('QA interrompido: o Supabase informado não está em localhost.');
}
if (!values.ANON_KEY || !values.SERVICE_ROLE_KEY) {
  throw new Error('O Supabase local não forneceu as chaves necessárias.');
}

const argPortIndex = process.argv.indexOf('--port');
const production = process.argv.includes('--production');
const port = process.argv.find((arg) => arg.startsWith('--port='))?.slice('--port='.length)
  ?? (argPortIndex >= 0 ? process.argv[argPortIndex + 1] : null)
  ?? process.env.GEEF_LOCAL_QA_PORT
  ?? '3501';
if (!/^\d{2,5}$/.test(port) || Number(port) < 1 || Number(port) > 65535) {
  throw new Error('Porta local inválida.');
}
const buildDirectory = process.env.GEEF_LOCAL_QA_BUILD_DIR?.trim()
  || (port === '3501' ? '.next-local-qa' : `.next-local-qa-${port}`);
if (!/^\.next-local-qa(?:-[a-zA-Z0-9_-]+)?$/.test(buildDirectory)) {
  throw new Error('GEEF_LOCAL_QA_BUILD_DIR precisa apontar para uma pasta .next-local-qa isolada.');
}

const localEnv = {
  ...process.env,
  GEEF_LOCAL_QA: '1',
  GEEF_LOCAL_QA_BUILD_DIR: buildDirectory,
  NEXT_PUBLIC_SUPABASE_URL: apiUrl.origin,
  GEEF_SUPABASE_URL: apiUrl.origin,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: values.ANON_KEY,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: values.PUBLISHABLE_KEY ?? values.ANON_KEY,
  SUPABASE_SERVICE_ROLE_KEY: values.SERVICE_ROLE_KEY,
  GEEF_SUPABASE_SERVICE_ROLE_KEY: values.SERVICE_ROLE_KEY,
};
const nextCli = path.join(root, 'node_modules', 'next', 'dist', 'bin', 'next');
if (production) {
  console.log('Gerando build de produção da Biblioteca com credenciais exclusivamente locais.');
  const build = spawnSync(process.execPath, [nextCli, 'build'], {
    cwd: root,
    env: localEnv,
    encoding: 'utf8',
    maxBuffer: 10 * 1024 * 1024,
    windowsHide: true,
  });
  if (build.error || build.status !== 0) {
    const output = `${build.stdout ?? ''}\n${build.stderr ?? ''}`;
    const lines = output.split(/\r?\n/);
    const relevant = new Set();
    lines.forEach((line, index) => {
      if (/failed to compile|\berror:|type error|parsing error|\berror -/i.test(line)) {
        for (let cursor = Math.max(0, index - 2); cursor <= Math.min(lines.length - 1, index + 2); cursor += 1) {
          relevant.add(cursor);
        }
      }
    });
    if (relevant.size) {
      console.error([...relevant].sort((left, right) => left - right).map((index) => lines[index]).join('\n'));
    } else if (output.trim()) {
      console.error(output.split(/\r?\n/).slice(-40).join('\n'));
    }
    throw new Error(`Build local de QA falhou${build.error ? `: ${build.error.message}` : ` (código ${build.status ?? 'desconhecido'})`}.`);
  }
  const buildSummary = `${build.stdout ?? ''}\n${build.stderr ?? ''}`
    .split(/\r?\n/)
    .filter((line) => /compiled successfully|generating static pages|finalizing page optimization|collecting page data/i.test(line));
  if (buildSummary.length) console.log(buildSummary.join('\n'));
  const copyAssets = spawnSync(process.execPath, [path.join(root, 'scripts', 'copy-standalone-assets.js')], {
    cwd: root,
    env: localEnv,
    encoding: 'utf8',
    windowsHide: true,
  });
  if (copyAssets.error || copyAssets.status !== 0) {
    throw new Error(`Não foi possível preparar os assets do build QA${copyAssets.error ? `: ${copyAssets.error.message}` : ` (código ${copyAssets.status ?? 'desconhecido'})`}.`);
  }
  if (copyAssets.stdout?.trim()) console.log(copyAssets.stdout.trim());
}

const mode = production ? 'produção local' : 'desenvolvimento';
console.log(`Iniciando QA da Biblioteca (${mode}) em http://127.0.0.1:${port} com Supabase local; build em ${buildDirectory}.`);
const server = production
  ? spawn(process.execPath, [path.join(root, buildDirectory, 'standalone', 'server.js')], {
    cwd: root,
    env: { ...localEnv, PORT: port, HOSTNAME: '127.0.0.1' },
    stdio: 'inherit',
    windowsHide: true,
  })
  : spawn(process.execPath, [nextCli, 'dev', '-p', port], {
  cwd: root,
  env: localEnv,
  stdio: 'inherit',
  windowsHide: true,
  });

server.on('error', (error) => {
  console.error(`Não foi possível iniciar o servidor local: ${error.message}`);
  process.exitCode = 1;
});
server.on('exit', (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  else process.exitCode = code ?? 1;
});
