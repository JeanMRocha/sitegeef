#!/usr/bin/env node

import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const lifecycleScript = fileURLToPath(new URL("./autoreflex-lifecycle.mjs", import.meta.url));
const result = spawnSync(process.execPath, [lifecycleScript, "start"], {
  cwd: process.cwd(),
  env: process.env,
  encoding: "utf8",
  stdio: "inherit",
  windowsHide: true,
});

if (result.error) {
  console.error(`[autoreflex:up] ${result.error.message}`);
  process.exit(1);
}

process.exit(result.status ?? 1);
