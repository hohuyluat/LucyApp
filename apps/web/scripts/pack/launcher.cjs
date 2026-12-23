"use strict";
/**
 * Lucy (bản Windows tự chạy) — chạy bằng runtime\node.exe đi kèm, không cần cài gì.
 * Luồng: mở cửa sổ app (có màn chờ) → bật MongoDB nền (127.0.0.1) → first-run (replica set, index, nội dung) → bật server Next → chuyển cửa sổ vào app.
 * Đóng cửa sổ app (hoặc chạy Dung-Lucy.bat) → tắt server + MongoDB êm. Dữ liệu người chơi ở %LOCALAPPDATA%\Lucy (giữ nguyên khi cập nhật bản mới).
 * Biến môi trường để thử/gỡ lỗi: LUCY_HOME, LUCY_PORT, LUCY_MONGO_PORT, LUCY_NODE, LUCY_MONGOD, LUCY_NO_BROWSER=1.
 */
const fs = require("fs");
const path = require("path");
const os = require("os");
const http = require("http");
const crypto = require("crypto");
const net = require("net");
const { spawn, spawnSync } = require("child_process");

const WIN = process.platform === "win32";
const ROOT = __dirname;
const NODE = process.env.LUCY_NODE || process.execPath;
const MONGOD = process.env.LUCY_MONGOD || path.join(ROOT, "runtime", WIN ? "mongod.exe" : "mongod");
const APP_DIR = path.join(ROOT, "app", "apps", "web");
const WEB_PORT = Number(process.env.LUCY_PORT || 3210);
const MONGO_PORT = Number(process.env.LUCY_MONGO_PORT || 27217);
const APP_URL = `http://127.0.0.1:${WEB_PORT}`;

function pickHome() {
  if (process.env.LUCY_HOME) return process.env.LUCY_HOME;
  if (!WIN) return path.join(os.homedir(), ".local", "share", "Lucy");
  const local = process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local");
  // MongoDB trên Windows kén đường dẫn có dấu tiếng Việt: nếu tên người dùng có ký tự ngoài ASCII thì dùng ProgramData
  if (/^[\x20-\x7e]*$/.test(local)) return path.join(local, "Lucy");
  return path.join(process.env.ProgramData || "C:\\ProgramData", "Lucy");
}
const HOME = pickHome();
const LOGDIR = path.join(HOME, "log");
const STOP_FLAG = path.join(HOME, "stop.flag");
fs.mkdirSync(LOGDIR, { recursive: true });
const LOG = path.join(LOGDIR, "launcher.log");
const log = (m) => { const line = `${new Date().toISOString()} ${m}\n`; try { fs.appendFileSync(LOG, line); } catch { /* bỏ qua */ } if (process.env.LUCY_VERBOSE) process.stdout.write(line); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function alertBox(msg) {
  log(`LỖI: ${msg}`);
  if (WIN) {
    const text = msg.replace(/'/g, "''");
    spawnSync("powershell.exe", ["-NoProfile", "-WindowStyle", "Hidden", "-Command", `Add-Type -AssemblyName PresentationFramework; [void][System.Windows.MessageBox]::Show('${text}', 'Lucy')`], { windowsHide: true });
  } else console.error(msg);
}

function httpStatus(url, timeout = 1500) {
  return new Promise((resolve) => {
    const req = http.get(url, { timeout }, (res) => { res.resume(); resolve(res.statusCode || 0); });
    req.on("timeout", () => { req.destroy(); resolve(0); });
    req.on("error", () => resolve(0));
  });
}
const portOpen = (port) => new Promise((resolve) => {
  const s = net.connect({ host: "127.0.0.1", port, timeout: 700 });
  s.on("connect", () => { s.destroy(); resolve(true); });
  s.on("timeout", () => { s.destroy(); resolve(false); });
  s.on("error", () => resolve(false));
});
async function waitFor(fn, ms, step = 500) { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await sleep(step); } return false; }

function findBrowser() {
  if (!WIN) return null;
  const pf = [process.env["ProgramFiles(x86)"], process.env.ProgramFiles, process.env.LOCALAPPDATA].filter(Boolean);
  const rel = ["Microsoft\\Edge\\Application\\msedge.exe", "Google\\Chrome\\Application\\chrome.exe", "BraveSoftware\\Brave-Browser\\Application\\brave.exe"];
  for (const r of rel) for (const base of pf) { const p = path.join(base, r); if (fs.existsSync(p)) return p; }
  return null;
}

// ---- màn chờ: hiện ngay khi bấm Lucy, tự chuyển vào app khi sẵn sàng ----
const status = { state: "starting", msg: "Đang chuẩn bị Lucy…" };
function splashServer() {
  const html = `<!doctype html><meta charset="utf-8"><title>Lucy</title><meta name="viewport" content="width=device-width,initial-scale=1">
<style>html,body{height:100%;margin:0}body{display:grid;place-items:center;background:radial-gradient(circle at 50% 30%,#3b2a7a,#0b0f26 70%);color:#fff;font-family:Segoe UI,system-ui,sans-serif;text-align:center}
.o{width:120px;height:120px;border-radius:50%;background:radial-gradient(circle at 35% 25%,#a58bff,#7250ff 60%,#42269f);position:relative;margin:0 auto 18px;animation:b 1.1s ease-in-out infinite}
.o:before,.o:after{content:"";position:absolute;top:44px;width:26px;height:26px;border-radius:50%;background:#fff;box-shadow:inset -4px -4px 0 #1b1440}.o:before{left:26px}.o:after{right:26px}
.o i{position:absolute;left:50px;top:78px;border:10px solid transparent;border-top:16px solid #ffb52e}@keyframes b{50%{transform:translateY(-10px)}}
h1{margin:0 0 6px;font-size:28px}p{margin:0;opacity:.8;max-width:30rem;padding:0 1rem}.e{color:#ff9aa8}</style>
<div><div class="o"><i></i></div><h1>Lucy</h1><p id="m">Đang chuẩn bị…</p></div>
<script>async function p(){try{const r=await(await fetch('/status',{cache:'no-store'})).json();document.getElementById('m').textContent=r.msg;
if(r.state==='ready'){location.replace(r.url);return}if(r.state==='error'){document.getElementById('m').className='e';return}}catch(e){}setTimeout(p,700)}p()</script>`;
  const srv = http.createServer((req, res) => {
    if (req.url === "/status") { res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" }); res.end(JSON.stringify({ ...status, url: APP_URL })); return; }
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }); res.end(html);
  });
  return new Promise((resolve) => srv.listen(0, "127.0.0.1", () => resolve({ srv, port: srv.address().port })));
}

function openWindow(url) {
  if (process.env.LUCY_NO_BROWSER === "1") return { child: null };
  const exe = findBrowser();
  if (exe) {
    const args = [`--app=${url}`, `--user-data-dir=${path.join(HOME, "browser")}`, "--no-first-run", "--no-default-browser-check", "--window-size=1180,820", "--disable-features=Translate,msEdgeSidebar"];
    const child = spawn(exe, args, { stdio: "ignore", windowsHide: false });
    child.on("error", (e) => log(`mở trình duyệt lỗi: ${e.message}`));
    return { child, t0: Date.now() };
  }
  // không có Edge/Chrome: mở trình duyệt mặc định (không theo dõi được lúc đóng → dùng Dung-Lucy.bat)
  if (WIN) spawn("cmd.exe", ["/c", "start", "", url], { stdio: "ignore", windowsHide: true });
  else spawn("xdg-open", [url], { stdio: "ignore" }).on("error", () => {});
  return { child: null };
}

function logFd(name) { return fs.openSync(path.join(LOGDIR, name), "a"); }
function killTree(child) {
  if (!child || child.exitCode !== null) return;
  if (WIN) spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { windowsHide: true });
  else try { process.kill(child.pid, "SIGTERM"); } catch { /* đã thoát */ }
}

async function main() {
  if (process.argv.includes("--stop")) { fs.writeFileSync(STOP_FLAG, "1"); console.log("Đã gửi lệnh dừng Lucy."); return; }
  try { fs.unlinkSync(STOP_FLAG); } catch { /* chưa có */ }

  // đang chạy rồi → chỉ mở thêm cửa sổ
  if ((await httpStatus(`${APP_URL}/api/health`)) === 200) { log("Lucy đã chạy sẵn, mở cửa sổ mới"); openWindow(APP_URL); return; }

  if (!fs.existsSync(MONGOD)) return alertBox(`Thiếu file ${MONGOD}.\nCó thể phần mềm diệt virus đã xóa nó — hãy giải nén lại gói Lucy và cho phép thư mục này.`);
  if (!fs.existsSync(path.join(APP_DIR, "server.js"))) return alertBox("Gói Lucy bị thiếu file (app\\apps\\web\\server.js). Hãy tải/giải nén lại.");

  const splash = await splashServer();
  const win = openWindow(`http://127.0.0.1:${splash.port}/`);
  let mongo = null, web = null, quitting = false;

  const cleanup = async () => {
    if (quitting) return; quitting = true;
    log("đang tắt…");
    killTree(web);
    spawnSync(NODE, [path.join(APP_DIR, "first-run.mjs"), "shutdown"], { cwd: APP_DIR, env: { ...process.env, LUCY_MONGO_PORT: String(MONGO_PORT) }, timeout: 20000, windowsHide: true });
    if (mongo && mongo.exitCode === null) await waitFor(() => mongo.exitCode !== null, 15000, 300);
    killTree(mongo);
    try { splash.srv.close(); } catch { /* bỏ qua */ }
    log("đã tắt");
  };
  const fail = async (msg) => { status.state = "error"; status.msg = msg; alertBox(msg); await sleep(500); await cleanup(); process.exit(1); };
  // đóng cửa sổ app (kể cả lúc đang chuẩn bị) → tắt hết; nếu trình duyệt thoát ngay vì đã giao cho tiến trình khác thì chờ Dung-Lucy.bat
  if (win.child) win.child.on("exit", () => { if (Date.now() - win.t0 < 5000) log("trình duyệt thoát sớm (đã giao cho tiến trình khác) → chờ lệnh dừng"); else void cleanup().then(() => process.exit(0)); });
  process.on("SIGINT", () => cleanup().then(() => process.exit(0)));
  process.on("SIGTERM", () => cleanup().then(() => process.exit(0)));

  // 1) MongoDB nền
  fs.mkdirSync(path.join(HOME, "data", "db"), { recursive: true });
  status.msg = "Đang bật cơ sở dữ liệu…";
  if (await portOpen(MONGO_PORT)) log("cổng MongoDB đã có tiến trình (lần chạy trước chưa tắt hẳn) → dùng lại");
  else {
    const out = logFd("mongod.out.log");
    mongo = spawn(MONGOD, ["--dbpath", path.join(HOME, "data", "db"), "--port", String(MONGO_PORT), "--bind_ip", "127.0.0.1", "--replSet", "rs0", "--oplogSize", "128", "--wiredTigerCacheSizeGB", "0.5", "--logpath", path.join(LOGDIR, "mongod.log"), "--logappend", "--setParameter", "diagnosticDataCollectionEnabled=false"], { stdio: ["ignore", out, out], windowsHide: true });
    mongo.on("exit", (code) => { log(`mongod thoát (code ${code})`); if (!quitting && !web) void fail(`Không bật được cơ sở dữ liệu (mã ${code}).\nNếu máy chưa có "Microsoft Visual C++ Redistributable 2015-2022", hãy cài rồi thử lại.\nChi tiết: ${path.join(LOGDIR, "mongod.log")}`); });
    mongo.on("error", (e) => void fail(`Không chạy được MongoDB: ${e.message}`));
  }

  // 2) khởi tạo dữ liệu
  status.msg = "Đang chuẩn bị dữ liệu (lần đầu mất khoảng 30 giây)…";
  const env = { ...process.env, LUCY_MONGO_PORT: String(MONGO_PORT), LUCY_DB: "lucyapp", LUCY_CONTENT_DIR: path.join(ROOT, "content"), LUCY_CONTENT_MARK: path.join(HOME, "content.mark") };
  const init = await new Promise((resolve) => {
    const out = logFd("first-run.log");
    const c = spawn(NODE, [path.join(APP_DIR, "first-run.mjs"), "init"], { cwd: APP_DIR, env, stdio: ["ignore", out, out], windowsHide: true });
    const timer = setTimeout(() => { killTree(c); resolve(-1); }, 5 * 60 * 1000);
    c.on("exit", (code) => { clearTimeout(timer); resolve(code); });
    c.on("error", () => resolve(-2));
  });
  if (quitting) return;
  if (init !== 0) return fail(`Chuẩn bị dữ liệu thất bại (mã ${init}). Xem ${path.join(LOGDIR, "first-run.log")}`);

  // 3) server Next
  status.msg = "Đang khởi động game…";
  let secret;
  const sf = path.join(HOME, "secret.txt");
  try { secret = fs.readFileSync(sf, "utf8").trim(); } catch { secret = ""; }
  if (secret.length < 32) { secret = crypto.randomBytes(48).toString("hex"); fs.writeFileSync(sf, secret); }
  const out = logFd("server.log");
  web = spawn(NODE, ["server.js"], {
    cwd: APP_DIR, stdio: ["ignore", out, out], windowsHide: true,
    env: { ...process.env, NODE_ENV: "production", PORT: String(WEB_PORT), HOSTNAME: "127.0.0.1", MONGODB_URI: `mongodb://127.0.0.1:${MONGO_PORT}/?replicaSet=rs0&directConnection=true`, MONGODB_DB: "lucyapp", JWT_SECRET: secret, APP_ORIGIN: APP_URL, LUCY_OFFLINE_APP: "1", NEXT_TELEMETRY_DISABLED: "1" },
  });
  web.on("exit", (code) => { log(`server thoát (code ${code})`); if (!quitting) void fail(`Server game dừng bất ngờ (mã ${code}). Xem ${path.join(LOGDIR, "server.log")}`); });
  if (!(await waitFor(async () => (await httpStatus(`${APP_URL}/api/health`)) === 200, 90000))) return fail(`Server game không lên được. Xem ${path.join(LOGDIR, "server.log")}`);
  status.state = "ready"; status.msg = "Sẵn sàng!";
  log("sẵn sàng");

  // 4) chạy tới khi đóng cửa sổ / có lệnh dừng
  while (!quitting) { if (fs.existsSync(STOP_FLAG)) { try { fs.unlinkSync(STOP_FLAG); } catch { /* bỏ qua */ } break; } await sleep(1000); }
  await cleanup();
  process.exit(0);
}
main().catch((e) => { alertBox(`Lỗi không mong đợi: ${e && e.stack || e}`); process.exit(1); });
