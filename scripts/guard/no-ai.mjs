#!/usr/bin/env node
// Rào chắn "không dùng AI" (US-0.11). Dùng: node scripts/guard/no-ai.mjs [--root <thư mục>]
// Quét: (1) package.json mọi workspace + lockfile, (2) mã nguồn tìm hostname API AI, (3) tên biến môi trường khóa AI.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const argRoot = process.argv.includes("--root") ? process.argv[process.argv.indexOf("--root") + 1] : null;
const root = resolve(argRoot ?? join(here, "..", ".."));
const block = JSON.parse(readFileSync(join(here, "blocklist.json"), "utf8"));

const SKIP_DIRS = new Set(["node_modules", ".next", ".git", "dist", "coverage", "docs", ".turbo"]);
const SRC_EXT = /\.(ts|tsx|js|jsx|mjs|cjs|json|yml|yaml|env|example|py|sh|css|html)$/i;
const findings = [];

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) {
      if (resolve(p) === here) continue; // chính danh sách chặn
      walk(p, out);
    } else out.push(p);
  }
  return out;
}

const files = walk(root);
const rel = (p) => relative(root, p);

// (1) dependency
const blocked = new Set(block.packages);
for (const f of files.filter((f) => f.endsWith("package.json"))) {
  let pkg;
  try { pkg = JSON.parse(readFileSync(f, "utf8")); } catch { continue; }
  for (const field of ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"]) {
    for (const name of Object.keys(pkg[field] ?? {})) if (blocked.has(name)) findings.push(`${rel(f)}: dependency bị chặn "${name}" (${field})`);
  }
}
const lock = join(root, "pnpm-lock.yaml");
if (existsSync(lock)) {
  const text = readFileSync(lock, "utf8");
  for (const name of blocked) {
    const esc = name.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
    if (new RegExp(`^\\s{2,}['"]?${esc}@`, "m").test(text)) findings.push(`pnpm-lock.yaml: gói bị chặn "${name}"`);
  }
}

// (2) hostname + (3) tên biến môi trường trong mã
for (const f of files) {
  if (!SRC_EXT.test(f) && !f.endsWith(".env.example")) continue;
  if (f.endsWith("pnpm-lock.yaml")) continue;
  const text = readFileSync(f, "utf8");
  for (const h of block.hostnames) if (text.includes(h)) findings.push(`${rel(f)}: hostname API AI "${h}"`);
  for (const e of block.env_names) if (text.includes(e)) findings.push(`${rel(f)}: biến môi trường khóa AI "${e}"`);
}

if (findings.length) {
  console.error("✗ Rào chắn KHÔNG-AI phát hiện vi phạm (US-0.11):");
  for (const x of findings) console.error("  - " + x);
  process.exit(1);
}
console.log(`✓ no-ai: không có dependency/hostname/khóa AI (${files.length} tệp đã quét)`);
