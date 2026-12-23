#!/usr/bin/env node
// US-0.6: quét secret trong repo (không cần dịch vụ ngoài). Fail nếu thấy khóa/token thật.
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";

export const PATTERNS = [
  ["AWS access key", /\bAKIA[0-9A-Z]{16}\b/],
  ["Private key block", /-----BEGIN (?:RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY-----/],
  ["GitHub token", /\bgh[pousr]_[A-Za-z0-9]{36,}\b/],
  ["Slack token", /\bxox[abprs]-[A-Za-z0-9-]{10,}\b/],
  ["Slack/Discord webhook", /https:\/\/(?:hooks\.slack\.com\/services|discord(?:app)?\.com\/api\/webhooks)\/[\w/-]{20,}/],
  ["Stripe live key", /\b(?:sk|rk)_live_[0-9a-zA-Z]{20,}\b/],
  ["Sentry DSN with key", /https:\/\/[0-9a-f]{20,}@[\w.-]+\.ingest\.[\w.]*sentry\.io\/\d+/],
  ["Google API key", /\bAIza[0-9A-Za-z_-]{35}\b/],
  ["Resend key", /\bre_[A-Za-z0-9]{20,}\b/],
  ["Mongo URI with password", /mongodb(?:\+srv)?:\/\/[^:\s/@]+:(?!password|pass|xxx|\*+|<)[^@\s/]{6,}@(?!localhost)/],
];
const SKIP_DIRS = new Set(["node_modules", ".next", ".git", "coverage", ".cache", "media", "playwright-report", "test-results"]);
const SKIP_EXT = /\.(png|jpe?g|gif|webp|ico|woff2?|mp3|mp4|pdf|lock|tsbuildinfo)$/i;
const SELF = /scripts\/guard\/secrets(\.test)?\.mjs$/;

export function scanText(text, name = "") {
  const hits = [];
  text.split("\n").forEach((line, i) => {
    if (/lucy-secret-ok/.test(line)) return;
    for (const [label, re] of PATTERNS) if (re.test(line)) hits.push({ file: name, line: i + 1, label });
  });
  return hits;
}

export function scanDir(root) {
  const hits = [];
  const walk = (dir) => {
    for (const f of readdirSync(dir)) {
      if (SKIP_DIRS.has(f)) continue;
      const p = join(dir, f);
      const st = statSync(p);
      if (st.isDirectory()) walk(p);
      else if (!SKIP_EXT.test(f) && st.size < 2_000_000 && !SELF.test(relative(root, p))) {
        if (/^\.env($|\.)/.test(f) && f !== ".env.example") hits.push({ file: relative(root, p), line: 0, label: ".env file không được nằm trong repo" });
        if (!/^\.env($|\.)/.test(f) || f === ".env.example") hits.push(...scanText(readFileSync(p, "utf8"), relative(root, p)));
      }
    }
  };
  walk(root);
  return hits;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const root = resolve(process.argv[2] ?? ".");
  // .env.local/.env nằm ngoài git (gitignore) nên chỉ coi là vi phạm khi bị track
  let tracked = null;
  try { tracked = new Set(execFileSync("git", ["ls-files"], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).split("\n")); } catch { /* không phải git repo */ }
  // file .env* chỉ vi phạm khi git THẬT SỰ track nó; ngoài git thì bỏ qua (đã .gitignore)
  const hits = scanDir(root).filter((h) => h.line !== 0 || (tracked && tracked.has(h.file)));
  if (hits.length) {
    for (const h of hits) console.error(`✗ ${h.file}:${h.line} — ${h.label}`);
    process.exit(1);
  }
  console.log("✓ không phát hiện secret");
}
