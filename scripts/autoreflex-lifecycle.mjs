#!/usr/bin/env node

import { spawn, spawnSync } from "node:child_process";
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const SCRIPT = path.resolve(ROOT, "scripts/autoreflex-local.mjs");
const STORAGE = path.join(ROOT, ".autoreflex");
const PID_FILE = path.join(STORAGE, "autoreflex-server.json");
const LOG_FILE = path.join(STORAGE, "autoreflex-server.log");
const ERROR_FILE = path.join(STORAGE, "autoreflex-server.error.log");
const HOST = process.env.AUTOREFLEX_HOST || "127.0.0.1";
const PORT = Number(process.env.AUTOREFLEX_PORT || 8090);
const HEALTH_URL = `http://${HOST}:${PORT}/health`;
const command = (process.argv[2] || "status").toLowerCase();

main().catch((error) => {
  console.error(`[autoreflex:${command}] ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});

async function main() {
  if (!existsSync(SCRIPT)) {
    throw new Error("Execute este comando na raiz do projeto GEEF.");
  }

  if (command === "start") return startService();
  if (command === "stop") return stopService();
  if (command === "status") return showStatus();
  throw new Error("Uso: node scripts/autoreflex-lifecycle.mjs <start|stop|status>");
}

async function startService() {
  const current = await getHealth();
  if (current.kind === "foreign") {
    throw new Error(`A porta ${PORT} respondeu, mas não pertence ao Autoreflex. Nada foi encerrado.`);
  }
  if (current.kind === "autoreflex") {
    const registration = readRegistration();
    const managed = registration && await isManagedProcess(registration);
    console.log(`Autoreflex já está ativo em ${HEALTH_URL} (${current.data.backend}).`);
    console.log(managed ? `Gerenciado pelo agente; PID ${registration.pid}.` : "Este processo já estava ativo e não foi iniciado pelo gerenciador.");
    return;
  }

  mkdirSync(STORAGE, { recursive: true });
  const stdoutFd = openSync(LOG_FILE, "a");
  const stderrFd = openSync(ERROR_FILE, "a");
  const child = spawn(process.execPath, [SCRIPT], {
    cwd: ROOT,
    detached: true,
    windowsHide: true,
    stdio: ["ignore", stdoutFd, stderrFd],
    env: {
      ...process.env,
      AUTOREFLEX_START_OLLAMA: process.env.AUTOREFLEX_START_OLLAMA ?? "1",
    },
  });
  closeSync(stdoutFd);
  closeSync(stderrFd);

  let childFailure;
  child.once("error", (error) => {
    childFailure = error;
  });
  child.once("exit", (code, signal) => {
    childFailure = new Error(`processo encerrou antes do health check (code=${code}, signal=${signal})`);
  });
  child.unref();

  const registration = {
    pid: child.pid,
    cwd: ROOT,
    script: SCRIPT,
    startedAt: new Date().toISOString(),
    managedBy: "autoreflex-lifecycle",
  };
  writeFileSync(PID_FILE, `${JSON.stringify(registration, null, 2)}\n`, "utf8");

  const timeoutMs = Number(process.env.AUTOREFLEX_START_TIMEOUT_MS || 120000);
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (childFailure) throw childFailure;
    const health = await getHealth();
    if (health.kind === "autoreflex" && health.data.ready) {
      const mode = health.data.modelReady ? "semântico com Ollama" : "lexical de contingência";
      console.log(`Autoreflex iniciado em ${HEALTH_URL} (${mode}; ${health.data.documents} documentos). PID ${child.pid}.`);
      console.log(`Logs: ${LOG_FILE} e ${ERROR_FILE}`);
      return;
    }
    if (health.kind === "foreign") {
      throw new Error(`A porta ${PORT} passou a responder com um serviço desconhecido; o processo iniciado não será encerrado automaticamente.`);
    }
    await sleep(400);
  }

  throw new Error(`Autoreflex não ficou pronto em ${timeoutMs} ms. O processo e os logs foram preservados para diagnóstico.`);
}

async function stopService() {
  const registration = readRegistration();
  if (!registration || !Number.isInteger(Number(registration.pid))) {
    const current = await getHealth();
    console.log(current.kind === "autoreflex"
      ? "Autoreflex está ativo, mas não foi iniciado pelo gerenciador. Não encerrei o processo."
      : "Autoreflex já está parado.");
    return;
  }

  if (!(await isManagedProcess(registration))) {
    if (!isProcessAlive(Number(registration.pid))) {
      removeRegistration(registration.pid);
      console.log("Registro de processo antigo removido; Autoreflex não está ativo por este gerenciador.");
      return;
    }
    throw new Error("O PID registrado não corresponde ao processo Autoreflex esperado. Por segurança, não encerrei nenhum processo.");
  }

  process.kill(Number(registration.pid), "SIGTERM");
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    if (!isProcessAlive(Number(registration.pid))) {
      removeRegistration(registration.pid);
      console.log("Autoreflex encerrado. O Ollama permanece ativo para não interromper outros usos locais.");
      return;
    }
    await sleep(250);
  }

  throw new Error("O processo ainda está ativo após SIGTERM; não forcei o encerramento.");
}

async function showStatus() {
  const health = await getHealth();
  if (health.kind === "autoreflex") {
    const registration = readRegistration();
    const managed = registration && await isManagedProcess(registration);
    console.log(JSON.stringify({
      status: "running",
      url: HEALTH_URL,
      backend: health.data.backend,
      modelReady: health.data.modelReady,
      documents: health.data.documents,
      managedByAgent: Boolean(managed),
      pid: managed ? registration.pid : null,
    }, null, 2));
    return;
  }

  if (health.kind === "foreign") {
    throw new Error(`A porta ${PORT} está ocupada por um serviço que não se identificou como Autoreflex.`);
  }
  console.log(JSON.stringify({ status: "stopped", url: HEALTH_URL }, null, 2));
}

async function getHealth() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 1500);
  try {
    const response = await fetch(HEALTH_URL, { cache: "no-store", signal: controller.signal });
    if (!response.ok) return { kind: "foreign" };
    const data = await response.json();
    const valid = data?.status === "ok"
      && typeof data.ready === "boolean"
      && typeof data.modelReady === "boolean"
      && Number.isFinite(data.documents)
      && ["ollama", "fallback"].includes(data.backend);
    return valid ? { kind: "autoreflex", data } : { kind: "foreign" };
  } catch {
    return { kind: "down" };
  } finally {
    clearTimeout(timeout);
  }
}

function readRegistration() {
  try {
    return JSON.parse(readFileSync(PID_FILE, "utf8"));
  } catch {
    return null;
  }
}

function removeRegistration(expectedPid) {
  const current = readRegistration();
  if (current && Number(current.pid) === Number(expectedPid)) {
    rmSync(PID_FILE, { force: true });
  }
}

async function isManagedProcess(registration) {
  const pid = Number(registration?.pid);
  if (!Number.isInteger(pid) || path.resolve(registration.cwd || "") !== ROOT || path.resolve(registration.script || "") !== SCRIPT) {
    return false;
  }
  const commandLine = getProcessCommandLine(pid);
  return commandLine.toLowerCase().includes(SCRIPT.toLowerCase());
}

function getProcessCommandLine(pid) {
  if (!isProcessAlive(pid)) return "";
  if (process.platform === "win32") {
    const result = spawnSync("powershell.exe", [
      "-NoProfile",
      "-NonInteractive",
      "-Command",
      `(Get-CimInstance Win32_Process -Filter 'ProcessId = ${pid}' -ErrorAction SilentlyContinue | Select-Object -ExpandProperty CommandLine)`,
    ], { encoding: "utf8", windowsHide: true, timeout: 5000 });
    return result.status === 0 ? String(result.stdout || "").trim() : "";
  }
  const result = spawnSync("ps", ["-p", String(pid), "-o", "args="], {
    encoding: "utf8",
    windowsHide: true,
    timeout: 5000,
  });
  return result.status === 0 ? String(result.stdout || "").trim() : "";
}

function isProcessAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
