const fs = require("fs");
const path = require("path");

function copyRecursive(source, target) {
  if (!fs.existsSync(source)) {
    return false;
  }

  fs.mkdirSync(target, { recursive: true });
  fs.cpSync(source, target, { recursive: true, force: true });
  return true;
}

const buildDirectory = process.env.GEEF_LOCAL_QA === "1"
  ? process.env.GEEF_LOCAL_QA_BUILD_DIR || ".next-local-qa"
  : ".next";
if (process.env.GEEF_LOCAL_QA === "1" && !/^\.next-local-qa(?:-[a-zA-Z0-9_-]+)?$/.test(buildDirectory)) {
  throw new Error("GEEF_LOCAL_QA_BUILD_DIR precisa apontar para uma pasta .next-local-qa isolada.");
}
const standaloneRoot = path.join(process.cwd(), buildDirectory, "standalone");
const staticSource = path.join(process.cwd(), buildDirectory, "static");
const staticTarget = path.join(standaloneRoot, buildDirectory, "static");
const publicSource = path.join(process.cwd(), "public");
const publicTarget = path.join(standaloneRoot, "public");

let copied = false;

copied = copyRecursive(staticSource, staticTarget) || copied;
copied = copyRecursive(publicSource, publicTarget) || copied;
for (const assetDirectory of ["data", "standard-fonts"]) {
  copied = copyRecursive(
    path.join(process.cwd(), "node_modules", "pdfkit", "js", assetDirectory),
    path.join(standaloneRoot, "node_modules", "pdfkit", "js", assetDirectory),
  ) || copied;
}

if (!copied) {
  console.log("[copy-standalone-assets] nothing to copy");
} else {
  console.log("[copy-standalone-assets] static and public assets synced");
}
