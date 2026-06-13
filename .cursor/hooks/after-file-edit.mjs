import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "..", "..");

function readStdin() {
  return new Promise((resolve) => {
    const chunks = [];
    process.stdin.on("data", (c) => chunks.push(c));
    process.stdin.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    process.stdin.resume();
  });
}

const raw = await readStdin();
let filePath = "";
try {
  const input = JSON.parse(raw || "{}");
  filePath = typeof input.file_path === "string" ? input.file_path : "";
} catch {
  process.exit(0);
}

if (!filePath || !fs.existsSync(filePath)) {
  process.exit(0);
}

let rel = path.relative(projectRoot, path.resolve(filePath));
if (rel.startsWith("..") || path.isAbsolute(rel)) {
  process.exit(0);
}

rel = rel.split(path.sep).join("/");
const ext = path.extname(rel).toLowerCase();
if (![".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"].includes(ext)) {
  process.exit(0);
}

spawnSync(process.platform === "win32" ? "npm.cmd" : "npm", ["run", "lint", "--", "--file", rel], {
  cwd: projectRoot,
  stdio: "inherit",
  shell: false,
});

process.exit(0);
