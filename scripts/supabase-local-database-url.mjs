import { spawnSync } from "node:child_process";
import path from "node:path";

export function getLocalDatabaseUrl() {
  const cliShim = path.resolve("node_modules/supabase/dist/supabase.js");
  const result = spawnSync(
    process.execPath,
    [cliShim, "status", "--workdir", ".local-geef", "-o", "env"],
    { encoding: "utf8", windowsHide: true },
  );

  if (result.error || result.status !== 0) {
    throw new Error("Supabase local indisponível; o QA exige o Docker GEEF local ativo.");
  }

  const values = Object.fromEntries((result.stdout ?? "").split(/\r?\n/).flatMap((line) => {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    return match ? [[match[1], match[2].replace(/^"|"$/g, "")]] : [];
  }));
  const connectionString = values.DB_URL;
  if (!connectionString) throw new Error("DB_URL local não foi fornecida pelo Supabase CLI.");

  const hostname = new URL(connectionString).hostname;
  if (!["127.0.0.1", "localhost", "::1"].includes(hostname)) {
    throw new Error("QA interrompido: a conexão do banco não aponta para localhost.");
  }

  return connectionString;
}
