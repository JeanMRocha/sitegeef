import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const backupDir = path.join(root, ".local-geef", "backups");
const container = "supabase_db_geef-biblioteca-local";
const mode = process.argv[2] ?? "backup";

function run(command, args, { capture = false } = {}) {
  const result = spawnSync(command, args, {
    cwd: root,
    encoding: capture ? "utf8" : undefined,
    stdio: capture ? ["ignore", "pipe", "pipe"] : "inherit",
    maxBuffer: 32 * 1024 * 1024,
    shell: false,
  });
  if (result.error) throw new Error(`${command} indisponível: ${result.error.message}`);
  if (result.status !== 0) {
    const details = capture ? `${result.stdout}\n${result.stderr}`.trim() : "";
    throw new Error(`${command} falhou com código ${result.status}${details ? `: ${details}` : ""}`);
  }
  return capture ? result.stdout : "";
}

function docker(args, options) {
  return run("docker", args, options);
}

function dockerAsLocalSuperuser(args, options) {
  return docker([
    "exec",
    container,
    "sh",
    "-c",
    'export PGPASSWORD="$POSTGRES_PASSWORD"; exec "$@"',
    "sh",
    ...args,
  ], options);
}

async function sha256(filePath) {
  return createHash("sha256").update(await readFile(filePath)).digest("hex");
}

async function getLatestBackup() {
  const entries = await readdir(backupDir, { withFileTypes: true });
  const names = entries
    .filter((entry) => entry.isFile() && /^geef-local-\d{8}T\d{6}Z\.dump$/.test(entry.name))
    .map((entry) => entry.name)
    .sort()
    .reverse();
  if (!names.length) throw new Error("Nenhum backup local encontrado em .local-geef/backups.");
  return path.join(backupDir, names[0]);
}

async function verifyBackup(backupPath) {
  const absolutePath = path.resolve(backupPath);
  if (path.dirname(absolutePath) !== path.resolve(backupDir)) {
    throw new Error("O arquivo precisa estar diretamente em .local-geef/backups.");
  }
  const manifestPath = `${absolutePath}.json`;
  const [manifestText, fileStats, digest] = await Promise.all([
    readFile(manifestPath, "utf8"),
    stat(absolutePath),
    sha256(absolutePath),
  ]);
  const manifest = JSON.parse(manifestText);
  if (manifest.format !== "pg_dump custom" || manifest.database !== "postgres") {
    throw new Error("Manifesto incompatível com backup local GEEF.");
  }
  if (manifest.sha256 !== digest || manifest.sizeBytes !== fileStats.size) {
    throw new Error("Integridade do backup inválida: tamanho ou SHA-256 diverge do manifesto.");
  }
  const archiveName = path.basename(absolutePath);
  const remotePath = `/tmp/${archiveName}`;
  try {
    docker(["cp", absolutePath, `${container}:${remotePath}`]);
    const listing = docker(
      ["exec", container, "pg_restore", "--list", remotePath],
      { capture: true },
    );
    if (!listing.startsWith(";\n; Archive created at ") || !listing.includes(";     Format: CUSTOM")) {
      throw new Error("pg_restore não reconheceu o cabeçalho do arquivo.");
    }
  } finally {
    docker(["exec", container, "rm", "-f", remotePath]);
  }
  return { absolutePath, archiveName, manifest };
}

async function createBackup() {
  docker(["inspect", "--format", "{{.State.Status}}", container]);
  await mkdir(backupDir, { recursive: true });
  const timestamp = `${new Date().toISOString().slice(0, 19).replaceAll("-", "").replaceAll(":", "")}Z`;
  const archiveName = `geef-local-${timestamp}.dump`;
  const remotePath = `/tmp/${archiveName}`;
  const localPath = path.join(backupDir, archiveName);
  const manifestPath = `${localPath}.json`;

  try {
    docker([
      "exec",
      container,
      "pg_dump",
      "-U",
      "postgres",
      "-d",
      "postgres",
      "--format=custom",
      "--no-owner",
      "--no-acl",
      "--file",
      remotePath,
    ]);
    docker(["cp", `${container}:${remotePath}`, localPath]);
    const fileStats = await stat(localPath);
    if (fileStats.size < 1024) throw new Error("O arquivo de backup ficou menor que 1 KiB.");
    const manifest = {
      createdAt: new Date().toISOString(),
      container,
      database: "postgres",
      format: "pg_dump custom",
      postgresVersion: docker(["exec", container, "psql", "-U", "postgres", "-d", "postgres", "-Atc", "show server_version"], { capture: true }).trim(),
      publicTableCount: Number(dockerAsLocalSuperuser([
        "psql",
        "-U",
        "supabase_admin",
        "-d",
        "postgres",
        "-Atc",
        "select count(*) from information_schema.tables where table_type = 'BASE TABLE' and table_schema = 'public'",
      ], { capture: true }).trim()),
      sizeBytes: fileStats.size,
      sha256: await sha256(localPath),
    };
    await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
  } finally {
    docker(["exec", container, "rm", "-f", remotePath]);
  }

  const verified = await verifyBackup(localPath);
  console.log(`Backup local validado: ${path.relative(root, verified.absolutePath)}`);
  console.log(`Tamanho: ${verified.manifest.sizeBytes} bytes; SHA-256: ${verified.manifest.sha256}`);
}

async function restoreCheck() {
  const backupPath = process.argv[3] ? path.resolve(root, process.argv[3]) : await getLatestBackup();
  const { archiveName, manifest } = await verifyBackup(backupPath);
  const scratchDatabase = `geef_restore_check_${process.pid}_${Date.now()}`;
  let created = false;
  const remotePath = `/tmp/${archiveName}`;
  try {
    docker(["cp", backupPath, `${container}:${remotePath}`]);
    dockerAsLocalSuperuser(["psql", "-U", "supabase_admin", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-c", `CREATE DATABASE \"${scratchDatabase}\"`]);
    created = true;
    dockerAsLocalSuperuser(["pg_restore", "--exit-on-error", "--no-owner", "--no-acl", "-U", "supabase_admin", "-d", scratchDatabase, remotePath]);
    const tableCount = Number(dockerAsLocalSuperuser([
      "psql",
      "-U",
      "supabase_admin",
      "-d",
      scratchDatabase,
      "-Atc",
      "select count(*) from information_schema.tables where table_type = 'BASE TABLE' and table_schema = 'public'",
    ], { capture: true }).trim());
    if (!Number.isInteger(tableCount) || tableCount !== manifest.publicTableCount) {
      throw new Error(`Contagem de tabelas públicas diverge: backup ${manifest.publicTableCount}, restaurado ${tableCount}.`);
    }
    console.log(`Restauração isolada validada em ${scratchDatabase}: ${tableCount} tabelas public restauradas.`);
    console.log(`Arquivo: ${archiveName}; SHA-256: ${manifest.sha256}`);
  } finally {
    if (created) {
      dockerAsLocalSuperuser(["psql", "-U", "supabase_admin", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-c", `DROP DATABASE \"${scratchDatabase}\"`]);
    }
    docker(["exec", container, "rm", "-f", remotePath]);
  }
}

if (mode === "backup") {
  await createBackup();
} else if (mode === "verify") {
  const backupPath = process.argv[3] ? path.resolve(root, process.argv[3]) : await getLatestBackup();
  const { archiveName, manifest } = await verifyBackup(backupPath);
  console.log(`Backup íntegro e legível: ${archiveName} (${manifest.sizeBytes} bytes).`);
} else if (mode === "restore-check") {
  await restoreCheck();
} else {
  throw new Error("Uso: node scripts/db-local-backup.mjs [backup|verify|restore-check] [arquivo.dump]");
}
