import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseIso2709File, type RemoteCatalogRecord } from "@/lib/biblioteca/sru-catalog";

export const Z3950_TARGET = "lx2.loc.gov:210/LCDB";
const RESULT_LIMIT = 10;
const OUTPUT_LIMIT = 1_000_000;
const TIMEOUT_MS = 8_000;

export type Z3950Result = { total: number; records: RemoteCatalogRecord[] };

export function buildZ3950Commands(query: string) {
  const term = query.trim();
  if (term.length < 2 || term.length > 100 || /[\u0000-\u001f\u007f"\\]/.test(term)) {
    throw new Error("A busca Z39.50 precisa ter entre 2 e 100 caracteres e não pode conter aspas nem controles.");
  }
  const compact = term.replace(/[\s-]/g, "");
  const isbn = /^(?:\d{9}[\dXx]|\d{13})$/.test(compact);
  const index = isbn ? 7 : 4;
  return `charset UTF-8 UTF-8 UTF-8\nfind @attr 1=${index} "${isbn ? compact.toUpperCase() : term}"\nshow 1+${RESULT_LIMIT}\nquit\n`;
}

async function runYaz(query: string): Promise<{ output: Uint8Array; stdout: string }> {
  const commands = buildZ3950Commands(query);
  const directory = await mkdtemp(join(tmpdir(), "geef-z3950-"));
  return new Promise((resolve, reject) => {
    const dumpPath = join(directory, "records.mrc");
    let child: ReturnType<typeof spawn>;
    try {
      child = spawn("yaz-client", ["-k", "1024", "-m", dumpPath, Z3950_TARGET], {
        cwd: directory,
        env: { ...process.env, HOME: directory, LANG: "C.UTF-8" },
        stdio: ["pipe", "pipe", "pipe"],
        windowsHide: true,
      });
    } catch {
      void rm(directory, { recursive: true, force: true });
      reject(new Error("O cliente Z39.50 não está instalado neste ambiente."));
      return;
    }
    if (!child.stdout || !child.stderr || !child.stdin) {
      void rm(directory, { recursive: true, force: true });
      child.kill("SIGKILL");
      reject(new Error("Não foi possível iniciar os canais do cliente Z39.50."));
      return;
    }

    let stdout = "";
    let stderr = "";
    let outputBytes = 0;
    let settled = false;
    let timedOut = false;
    let limitExceeded = false;
    const finish = async (error?: Error, result?: { output: Uint8Array; stdout: string }) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      await rm(directory, { recursive: true, force: true });
      if (error) reject(error);
      else if (result) resolve(result);
      else reject(new Error("O cliente Z39.50 encerrou sem resultado."));
    };
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, TIMEOUT_MS);

    child.stdout.on("data", (chunk: Buffer) => {
      if (limitExceeded) return;
      outputBytes += chunk.length;
      if (outputBytes > OUTPUT_LIMIT) {
        limitExceeded = true;
        child.kill("SIGKILL");
      } else stdout += chunk.toString("utf8");
    });
    child.stderr.on("data", (chunk: Buffer) => {
      if (limitExceeded) return;
      outputBytes += chunk.length;
      if (outputBytes > OUTPUT_LIMIT) {
        limitExceeded = true;
        child.kill("SIGKILL");
      } else stderr += chunk.toString("utf8");
    });
    child.on("error", (error) => {
      void finish(error.message.includes("ENOENT")
        ? new Error("O cliente Z39.50 não está instalado neste ambiente.")
        : new Error("Não foi possível iniciar o cliente Z39.50."));
    });
    child.on("close", async (code) => {
      if (settled) return;
      try {
        if (timedOut) {
          await finish(new Error("A Library of Congress não respondeu à consulta Z39.50 em até 8 segundos."));
          return;
        }
        if (limitExceeded) {
          await finish(new Error("A resposta Z39.50 ultrapassou o limite de 1 MB."));
          return;
        }
        const file = await stat(dumpPath).catch(() => null);
        const hitCount = Number(stdout.match(/Number of hits:\s*(\d+)/i)?.[1] ?? 0);
        if (code !== 0 || file?.size && file.size > OUTPUT_LIMIT) {
          await finish(new Error("A consulta Z39.50 falhou ou ultrapassou o limite de 1 MB."));
          return;
        }
        if (!file && hitCount === 0) {
          await finish(undefined, { output: new Uint8Array(), stdout: `${stdout}\n${stderr}` });
          return;
        }
        if (!file) {
          await finish(new Error("O cliente Z39.50 não salvou os registros encontrados."));
          return;
        }
        await finish(undefined, { output: new Uint8Array(await readFile(dumpPath)), stdout: `${stdout}\n${stderr}` });
      } catch {
        await finish(new Error("Não foi possível ler os registros retornados por Z39.50."));
      }
    });
    child.stdin.end(commands);
  });
}

export async function searchZ3950Catalog(query: string, client = runYaz): Promise<Z3950Result> {
  const { output, stdout } = await client(query);
  if (!output.length) return { total: Number(stdout.match(/Number of hits:\s*(\d+)/i)?.[1] ?? 0), records: [] };
  const parsed = parseIso2709File(output);
  const total = Number(stdout.match(/Number of hits:\s*(\d+)/i)?.[1] ?? parsed.total);
  return { total, records: parsed.records.slice(0, RESULT_LIMIT) };
}
