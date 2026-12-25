#!/usr/bin/env node
/**
 * MỘT LỆNH để chạy Lucy:   pnpm play          (dev, hot-reload)
 *                          pnpm play:prod     (build + chạy bản production — mượt nhất)
 * Tùy chọn: --port 3005 · --webpack (tắt Turbopack) · --no-warm (không làm nóng route)
 *
 * Làm tuần tự, dừng ngay và nói rõ nguyên nhân nếu một bước hỏng:
 *   1. kiểm tra Node, cài phụ thuộc nếu thiếu;
 *   2. tạo apps/web/.env.local (JWT_SECRET ngẫu nhiên) nếu chưa có;
 *   3. bật MongoDB (docker compose) nếu chưa nối được, chờ tới khi sẵn sàng;
 *   4. chuẩn bị DB (index/cấu hình; bài thử chỉ khi kho trống) — an toàn chạy lại;
 *   5. chọn cổng trống, bật Next, làm nóng các trang chính để lần mở đầu không phải chờ compile.
 */
import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import net from "node:net";
import { networkInterfaces } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const WEB = join(ROOT, "apps/web");
const args = process.argv.slice(2);
const flag = (n) => args.includes(`--${n}`);
const opt = (n) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : undefined; };
const PROD = flag("prod");

const c = (code, s) => (process.stdout.isTTY ? `\x1b[${code}m${s}\x1b[0m` : s);
const step = (s) => console.log(c(36, `\n▸ ${s}`));
const ok = (s) => console.log(c(32, `  ✓ ${s}`));
const warn = (s) => console.log(c(33, `  ! ${s}`));
const die = (s, hint) => { console.error(c(31, `\n✗ ${s}`)); if (hint) console.error(`  → ${hint}`); process.exit(1); };
const run = (cmd, a, o = {}) => spawnSync(cmd, a, { cwd: ROOT, stdio: "inherit", shell: false, ...o });

// 1 ── môi trường -----------------------------------------------------------------
step("Kiểm tra môi trường");
const major = Number(process.versions.node.split(".")[0]);
if (major < 20) die(`Cần Node ≥ 20 (đang dùng ${process.versions.node})`, "Cài Node 20/22 rồi chạy lại.");
if (run("pnpm", ["--version"], { stdio: "ignore" }).status !== 0) die("Chưa có pnpm", "Chạy: corepack enable   (hoặc npm i -g pnpm)");
ok(`Node ${process.versions.node}`);
if (!existsSync(join(WEB, "node_modules/next"))) {
  step("Cài phụ thuộc (lần đầu)");
  if (run("pnpm", ["install"]).status !== 0) die("pnpm install thất bại");
}

// 2 ── .env.local ------------------------------------------------------------------
const envFile = join(WEB, ".env.local");
if (!existsSync(envFile)) {
  copyFileSync(join(ROOT, ".env.example"), envFile);
  writeFileSync(envFile, readFileSync(envFile, "utf8").replace(/^JWT_SECRET=.*$/m, `JWT_SECRET=${randomBytes(32).toString("hex")}`));
  ok("đã tạo apps/web/.env.local (JWT_SECRET ngẫu nhiên)");
}
const env = { ...Object.fromEntries(readFileSync(envFile, "utf8").split("\n").map((l) => /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(l)).filter(Boolean).map((m) => [m[1], m[2]])), ...process.env };
if ((env.JWT_SECRET ?? "").length < 32) die("JWT_SECRET trong apps/web/.env.local phải dài ≥ 32 ký tự", "Xóa dòng JWT_SECRET để script tự sinh, hoặc tự đặt chuỗi dài hơn.");

// 3 ── MongoDB ---------------------------------------------------------------------
const reachable = (host, port, ms = 1500) => new Promise((res) => {
  const s = net.connect({ host, port });
  const done = (v) => { s.destroy(); res(v); };
  s.setTimeout(ms, () => done(false)); s.once("connect", () => done(true)); s.once("error", () => done(false));
});
step("MongoDB");
let mongo;
try { mongo = new URL(env.MONGODB_URI ?? "mongodb://localhost:27027"); } catch { die("MONGODB_URI không hợp lệ", "Xem .env.example"); }
const mHost = mongo.hostname || "localhost", mPort = Number(mongo.port || 27017);
if (await reachable(mHost, mPort)) ok(`đã kết nối được ${mHost}:${mPort}`);
else if (!["localhost", "127.0.0.1"].includes(mHost)) die(`Không nối được MongoDB ở ${mHost}:${mPort}`, "Kiểm tra MONGODB_URI/mạng.");
else {
  warn(`chưa có MongoDB ở cổng ${mPort} — bật bằng docker compose…`);
  if (spawnSync("docker", ["--version"], { stdio: "ignore" }).status !== 0) die("Không có Docker để bật MongoDB", "Cài Docker Desktop (bật WSL integration) hoặc tự chạy MongoDB replica set rồi đặt MONGODB_URI.");
  if (spawnSync("docker", ["info"], { stdio: "ignore" }).status !== 0) die("Docker chưa chạy", "Mở Docker Desktop rồi chạy lại.");
  if (run("docker", ["compose", "up", "-d", "--wait", "mongo"]).status !== 0) die("Không bật được MongoDB bằng docker compose", "Xem log: docker compose logs mongo");
  ok("MongoDB đã sẵn sàng");
}

// 4 ── chuẩn bị DB -----------------------------------------------------------------
step("Chuẩn bị cơ sở dữ liệu");
if (run("pnpm", ["--filter", "web", "db:bootstrap"], { env: { ...process.env } }).status !== 0) die("Chuẩn bị DB thất bại", "Xem lỗi phía trên; thử: pnpm db:up");

// 5 ── cổng + Next -----------------------------------------------------------------
const healthy = async (port) => { try { const r = await fetch(`http://localhost:${port}/api/health`, { signal: AbortSignal.timeout(2500) }); return r.ok; } catch { return false; } };
step("Khởi động ứng dụng");
let port = Number(opt("port") ?? process.env.PORT ?? 3000);
if (await reachable("localhost", port, 600)) {
  if (await healthy(port)) { ok(`Lucy đang chạy sẵn: http://localhost:${port}`); process.exit(0); }
  const taken = port;
  while (await reachable("localhost", port, 600)) port++;
  warn(`cổng ${taken} đang bị chương trình khác dùng → dùng cổng ${port}`);
}
// mở được cả bằng 127.0.0.1 và IP LAN (điện thoại, máy khác): bản production chỉ nhận đúng các địa chỉ khai báo ở đây
const lan = Object.values(networkInterfaces()).flat().filter((i) => i && i.family === "IPv4" && !i.internal).map((i) => `http://${i.address}:${port}`);
const extra = [process.env.APP_ORIGIN_EXTRA, `http://localhost:${port}`, `http://127.0.0.1:${port}`, ...lan].filter(Boolean).join(",");
const childEnv = { ...process.env, PORT: String(port), APP_ORIGIN: process.env.APP_ORIGIN ?? `http://localhost:${port}`, APP_ORIGIN_EXTRA: extra, NEXT_TELEMETRY_DISABLED: "1" };
const next = (a) => ["--filter", "web", "exec", "next", ...a];
if (PROD) {
  step("Build bản production (1–2 phút lần đầu)");
  if (run("pnpm", next(["build"]), { env: childEnv }).status !== 0) die("Build thất bại", "Xem lỗi phía trên.");
}
const nextArgs = PROD ? ["start", "-p", String(port)] : ["dev", "-p", String(port), ...(flag("webpack") ? [] : ["--turbopack"])];
const child = spawn("pnpm", next(nextArgs), { cwd: ROOT, stdio: "inherit", env: childEnv });
let stopping = false;
const stop = () => { stopping = true; child.kill("SIGINT"); };
process.on("SIGINT", stop); process.on("SIGTERM", stop);
child.on("exit", (code) => { if (!stopping && code) console.error(c(31, `\n✗ Next dừng bất thường (mã ${code}).`)); process.exit(code ?? 0); });

const t0 = Date.now();
let up = false;
while (!up && Date.now() - t0 < 180_000) { await new Promise((r) => setTimeout(r, 600)); up = await healthy(port); }
if (!up) die("Ứng dụng không phản hồi sau 3 phút", "Xem log phía trên.");

if (!PROD && !flag("no-warm")) {
  // Dev compile từng route khi được gọi lần đầu (7–25 giây). Gọi sẵn để người dùng đầu tiên không phải chờ.
  for (const path of ["/", "/api/me", "/api/home", "/api/zones", "/arcade", "/shop", "/inventory", "/profile"]) {
    await fetch(`http://localhost:${port}${path}`, { signal: AbortSignal.timeout(120_000), redirect: "manual" }).catch(() => {});
  }
}
console.log(c(32, `\n✓ Sẵn sàng sau ${Math.round((Date.now() - t0) / 1000)}s →  http://localhost:${port}\n`) + "  (Ctrl+C để dừng)\n");
