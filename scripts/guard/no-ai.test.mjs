// US-0.11 #4: chứng minh rào chắn THỰC SỰ fail khi có vi phạm. Chạy: node --test scripts/guard
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const guard = join(dirname(fileURLToPath(import.meta.url)), "no-ai.mjs");
const run = (root) => spawnSync("node", [guard, "--root", root], { encoding: "utf8" });
function fixture(files) {
  const root = mkdtempSync(join(tmpdir(), "noai-"));
  for (const [p, c] of Object.entries(files)) { mkdirSync(dirname(join(root, p)), { recursive: true }); writeFileSync(join(root, p), c); }
  return root;
}

test("repo sạch → pass", () => {
  const r = run(fixture({ "apps/web/package.json": JSON.stringify({ dependencies: { next: "15.0.0" } }), "apps/web/a.ts": "export const x = 1;" }));
  assert.equal(r.status, 0, r.stderr);
});
test("thêm dependency AI vào workspace → fail", () => {
  const r = run(fixture({ "apps/web/package.json": JSON.stringify({ dependencies: { openai: "^4.0.0" } }) }));
  assert.equal(r.status, 1);
  assert.match(r.stderr, /openai/);
});
test("SDK Anthropic ở devDependencies của package con → fail", () => {
  const r = run(fixture({ "packages/x/package.json": JSON.stringify({ devDependencies: { "@anthropic-ai/sdk": "1" } }) }));
  assert.equal(r.status, 1);
});
test("hostname API AI trong mã → fail", () => {
  const r = run(fixture({ "scripts/content/fetch.ts": "fetch('https://api.openai.com/v1/chat/completions')" }));
  assert.equal(r.status, 1);
  assert.match(r.stderr, /api\.openai\.com/);
});
test("khóa AI trong schema env → fail", () => {
  const r = run(fixture({ "apps/web/src/env.ts": "z.string() // OPENAI_API_KEY" }));
  assert.equal(r.status, 1);
});
test("gói bị chặn xuất hiện trong lockfile → fail", () => {
  const r = run(fixture({ "pnpm-lock.yaml": "packages:\n  openai@4.0.0:\n    resolution: {}\n" }));
  assert.equal(r.status, 1);
});
