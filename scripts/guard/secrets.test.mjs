import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { scanDir, scanText } from "./secrets.mjs";

const fake = (s) => s.replace(/_/g, ""); // tránh làm bản thân file test chứa secret thật
test("phát hiện các loại khóa", () => {
  assert.equal(scanText(fake("k = AKIA_ABCDEFGHIJKLMNOP"), "a").length, 1);
  assert.equal(scanText(fake("-----BEGIN RSA PRIVATE KEY-----"), "a").length, 1);
  assert.equal(scanText("t = ghp" + "_" + "a".repeat(36), "a").length, 1);
  assert.equal(scanText("sk" + "_live_" + "a".repeat(24), "a").length, 1);
  assert.equal(scanText("mongodb+srv://admin:Sup3rSecret99@cluster0.mongodb.net/db", "a").length, 1);
  assert.equal(scanText(fake("https://hooks.slack.com/services/") + "T0000000/B0000000/abcdefghijklmnopqrstuvwx", "a").length, 1);
});
test("không báo nhầm: localhost, placeholder, chú thích lucy-secret-ok", () => {
  assert.equal(scanText("mongodb://localhost:27027/lucyapp", "a").length, 0);
  assert.equal(scanText("MONGODB_URI=mongodb://user:password@db.example.com/x", "a").length, 0);
  assert.equal(scanText(fake("AKIA_ABCDEFGHIJKLMNOP") + " // lucy-secret-ok", "a").length, 0);
  assert.equal(scanText("JWT_SECRET=change-me-to-a-long-random-string", "a").length, 0);
});
test("quét thư mục: bắt secret trong file, bỏ qua node_modules", () => {
  const d = mkdtempSync(join(tmpdir(), "sec-"));
  writeFileSync(join(d, "ok.ts"), "const a = 1;\n");
  writeFileSync(join(d, "bad.ts"), fake("const k = 'AKIA_ABCDEFGHIJKLMNOP';\n"));
  const hits = scanDir(d);
  assert.deepEqual(hits.map((h) => h.file), ["bad.ts"]);
});
