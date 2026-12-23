import { access } from "node:fs/promises";
import { spawnSync } from "node:child_process";

const databaseContainer = "supabase_db_geef-biblioteca-local";
const port = process.env.GEEF_LOCAL_QA_PORT ?? "3501";
const qaUrl = `http://127.0.0.1:${port}/biblioteca/livros`;
const steps = [
  "db:local:test-rls",
  "db:local:test-rbac-roles",
  "db:local:test-library-rbac",
  "db:local:test-visitas",
  "db:local:test-signed-url-rate-limit",
  "db:local:test-associacao-export",
  "db:local:test-associacao-import",
  "db:local:test-interbibliotecas",
  "db:local:test-reader-renewal",
  "db:local:test-reader-association",
  "db:local:test-p2p-rls",
  "db:local:test-loan-reconciliation",
  "db:local:test-concurrency",
  "db:local:test-acquisition-tiers",
  "db:local:test-acquisition-budget",
  "db:local:test-acquisition-budget-concurrency",
  "db:local:test-calendar",
  "db:local:test-circulation-policy",
  "db:local:test-reservation-policy",
  "db:local:test-reservation-round-robin",
  "db:local:test-reservation-round-robin-concurrency",
  "db:local:test-digital-storage-integrity",
  "db:local:test-digital-storage-repair",
  "db:local:test-digital-storage-orphan-cleanup",
  "db:local:test-digital-storage-delete-audit",
  "db:local:test-reservation-checkout",
  "db:local:test-exemplar-code-pattern",
  "db:local:test-exemplar-code-pattern-concurrency",
  "db:local:test-reservation-concurrency",
  "db:local:test-reminders",
  "db:local:test-association-expiry",
  "db:local:test-opac-pagination",
  "db:local:test-opac-availability",
  "db:local:test-opac-visibility",
  "db:local:test-opac-cql",
  "db:local:test-oai-pagination",
  "db:local:test-marc-subjects",
  "db:local:test-report-inventory",
  "db:local:test-report-serials",
  "db:local:test-report-acquisitions",
  "test",
  "type-check",
  "qa:local:rbac-role-selector",
  "qa:local:library-config-tabs",
  "qa:local:library-module",
  "qa:local:library-consult-only",
  "qa:local:library-report-volume",
];

try {
  await access(".local-geef/QA_ACCOUNTS.md");
} catch {
  throw new Error("Fixtures de QA ausentes. Execute npm run db:local:import após preparar o Supabase local.");
}

const docker = spawnSync("docker", ["inspect", "--format", "{{.State.Status}}|{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}", databaseContainer], {
  encoding: "utf8",
  windowsHide: true,
});
const [containerStatus, healthStatus] = docker.stdout?.trim().split("|") ?? [];
if (docker.error || docker.status !== 0 || containerStatus !== "running" || !["healthy", "none"].includes(healthStatus)) {
  throw new Error(`O container ${databaseContainer} precisa estar saudável. Confira npm run db:local:start e a saúde do Supabase local.`);
}

try {
  const response = await fetch(qaUrl, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
} catch (error) {
  throw new Error(`Servidor QA local indisponível em ${qaUrl}. Inicie-o com npm run dev:local:qa. ${error.message}`);
}

console.log("QA local da Biblioteca: banco Docker e servidor autenticado local confirmados.");
console.log("A suíte não reseta nem importa o banco e não acessa o Supabase remoto.");

for (const [index, script] of steps.entries()) {
  console.log(`\n[${index + 1}/${steps.length}] npm run ${script}`);
  const command = process.platform === "win32" ? (process.env.ComSpec ?? "cmd.exe") : "npm";
  const args = process.platform === "win32"
    ? ["/d", "/s", "/c", `npm.cmd run ${script}`]
    : ["run", script];
  const result = spawnSync(command, args, {
    cwd: process.cwd(),
    env: process.env,
    stdio: "inherit",
    windowsHide: true,
  });

  if (result.error) throw new Error(`${script}: ${result.error.message}`);
  if (result.status !== 0) {
    process.exitCode = result.status ?? 1;
    console.error(`\nSuíte interrompida em ${script}; os passos seguintes não foram executados.`);
    break;
  }
}

if (!process.exitCode) console.log(`\nSuíte local aprovada: ${steps.length} comandos concluídos.`);
