#!/usr/bin/env node
/**
 * Dựng gói Windows tự chạy: dist/Lucy-Windows.zip (+ Lucy-Windows.json).
 *   pnpm pack:windows            (cần mạng lần đầu để tải Node/MongoDB bản Windows; có cache ở .cache/pack)
 * Bên trong: runtime\node.exe, runtime\mongod.exe, app\ (Next standalone), content\ (kho nội dung thật), launcher + Lucy.vbs/Lucy.bat.
 * Mọi nhị phân tải về đều được kiểm tra checksum công bố của nhà phát hành; sai là dừng.
 */
import { createHash } from "node:crypto";
import { createReadStream, createWriteStream, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = join(HERE, "../..");
const ROOT = join(WEB, "../..");
const CACHE = join(ROOT, ".cache", "pack");
const DIST = join(ROOT, "dist");
const STAGE = join(DIST, "stage", "Lucy");
const MONGO_VERSION = process.env.LUCY_MONGO_VERSION || "7.0.45"; // cùng dòng với `mongo:7` của docker-compose
const ARGON2_PKG = "@node-rs/argon2-win32-x64-msvc";
const step = (m) => console.log(`\n▶ ${m}`);
const run = (cmd, args, o = {}) => { const r = spawnSync(cmd, args, { stdio: "inherit", cwd: o.cwd ?? ROOT, env: { ...process.env, ...(o.env ?? {}) } }); if (r.status !== 0) { console.error(`✗ lệnh lỗi: ${cmd} ${args.join(" ")}`); process.exit(1); } };

async function sha256(file) { const h = createHash("sha256"); await pipeline(createReadStream(file), h); return h.digest("hex"); }
async function fetchText(url) { const r = await fetch(url); if (!r.ok) throw new Error(`${url} → ${r.status}`); return r.text(); }
async function download(url, dest, expectSha) {
  mkdirSync(dirname(dest), { recursive: true });
  if (existsSync(dest) && (await sha256(dest)) === expectSha) { console.log(`  (cache) ${dest}`); return; }
  console.log(`  tải ${url}`);
  const r = await fetch(url); if (!r.ok || !r.body) throw new Error(`${url} → ${r.status}`);
  const total = Number(r.headers.get("content-length") || 0); let got = 0, last = 0;
  const src = Readable.fromWeb(r.body);
  src.on("data", (c) => { got += c.length; if (total && got - last > total / 20) { last = got; process.stdout.write(`    ${Math.round((got / total) * 100)}%\r`); } });
  await pipeline(src, createWriteStream(dest));
  const sum = await sha256(dest);
  if (sum !== expectSha) { rmSync(dest); throw new Error(`Sai checksum cho ${url}: ${sum} ≠ ${expectSha}`); }
  console.log("    ✓ checksum khớp");
}
const pyzip = (...a) => run("python3", [join(HERE, "pyzip.py"), ...a]);

rmSync(join(DIST, "stage"), { recursive: true, force: true });
mkdirSync(STAGE, { recursive: true });
const stamp = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 12);
const version = `${stamp.slice(0, 4)}.${stamp.slice(4, 6)}.${stamp.slice(6, 8)}-${stamp.slice(8, 12)}`;

step("1/7 Xuất kho nội dung thật (chỉ đọc DB hiện tại, bỏ DEV-FIXTURE)");
run("pnpm", ["--filter", "web", "exec", "tsx", "scripts/pack/export-content.ts", join(STAGE, "content")]);
writeFileSync(join(STAGE, "content", "VERSION"), version);

step("2/7 Build Next (standalone, ra .next-win — không đụng bản dev đang chạy)");
rmSync(join(WEB, ".next-win"), { recursive: true, force: true });
run("pnpm", ["--filter", "web", "build"], { env: { LUCY_STANDALONE: "1", NEXT_DIST_DIR: ".next-win", NODE_ENV: "production" } });
const sa = join(WEB, ".next-win", "standalone");
if (!existsSync(join(sa, "apps", "web", "server.js"))) { console.error("✗ không thấy standalone/apps/web/server.js"); process.exit(1); }
cpSync(sa, join(STAGE, "app"), { recursive: true, verbatimSymlinks: true });
const appWeb = join(STAGE, "app", "apps", "web");
cpSync(join(WEB, ".next-win", "static"), join(appWeb, ".next-win", "static"), { recursive: true });
cpSync(join(WEB, "public"), join(appWeb, "public"), { recursive: true });

step("3/7 Đóng gói first-run (esbuild)");
run("pnpm", ["--filter", "web", "exec", "esbuild", "scripts/pack/first-run.ts", "--bundle", "--platform=node", "--format=esm", "--target=node22", "--external:mongodb", "--external:@node-rs/argon2", "--log-level=warning", `--banner:js=import { createRequire as __cr } from "node:module"; const require = __cr(import.meta.url);`, `--outfile=${join(appWeb, "first-run.mjs")}`]);

step("4/7 node_modules cho Windows (npm, layout phẳng: đường dẫn ngắn, không symlink)");
// Layout symlink của pnpm không dùng được sau khi zip → dựng lại node_modules bằng npm với đúng phiên bản đang dùng, nhắm win32-x64.
rmSync(join(STAGE, "app", "node_modules"), { recursive: true, force: true });
rmSync(join(appWeb, "node_modules"), { recursive: true, force: true });
const ver = (p) => JSON.parse(readFileSync(join(WEB, "node_modules", p, "package.json"), "utf8")).version;
const deps = { next: ver("next"), react: ver("react"), "react-dom": ver("react-dom"), mongodb: ver("mongodb"), "@node-rs/argon2": ver("@node-rs/argon2"), [ARGON2_PKG]: ver("@node-rs/argon2") };
const npmDir = join(CACHE, "npm-app");
rmSync(npmDir, { recursive: true, force: true });
mkdirSync(npmDir, { recursive: true });
writeFileSync(join(npmDir, "package.json"), JSON.stringify({ name: "lucy-runtime", private: true, version: "0.0.0", dependencies: deps }, null, 2));
run("npm", ["install", "--omit=dev", "--omit=optional", "--ignore-scripts", "--no-audit", "--no-fund", "--no-package-lock", "--force", "--os=win32", "--cpu=x64", "--prefix", npmDir]);
cpSync(join(npmDir, "node_modules"), join(STAGE, "app", "node_modules"), { recursive: true });
rmSync(join(STAGE, "app", "node_modules", ".bin"), { recursive: true, force: true }); // chỉ là symlink tiện ích CLI, runtime không dùng
const natives = []; const scan = (b) => { for (const e of readdirSync(b, { withFileTypes: true })) { const p = join(b, e.name); if (e.isDirectory()) scan(p); else if (e.name.endsWith(".node")) natives.push(relative(STAGE, p)); } }; scan(join(STAGE, "app"));
console.log("  module native trong gói:\n   " + natives.join("\n   "));
const foreign = natives.filter((n) => !/win32/.test(n));
if (foreign.length || !natives.length) { console.error("✗ module native phải là Windows và không được thiếu:\n  " + foreign.join("\n  ")); process.exit(1); }
const links = []; const scanLinks = (b) => { for (const e of readdirSync(b, { withFileTypes: true })) { const p = join(b, e.name); if (e.isSymbolicLink()) links.push(relative(STAGE, p)); else if (e.isDirectory()) scanLinks(p); } }; scanLinks(join(STAGE, "app"));
if (links.length) { console.error("✗ còn symlink (Windows không dùng được):\n  " + links.slice(0, 10).join("\n  ")); process.exit(1); }

step("5/7 Node (Windows x64)");
const idx = JSON.parse(await fetchText("https://nodejs.org/dist/index.json"));
const nodeVer = idx.find((x) => x.lts && x.version.startsWith("v22."))?.version;
if (!nodeVer) throw new Error("không tìm được Node 22 LTS");
const nodeZipName = `node-${nodeVer}-win-x64.zip`;
const nodeSums = await fetchText(`https://nodejs.org/dist/${nodeVer}/SHASUMS256.txt`);
const nodeSha = nodeSums.split("\n").find((l) => l.endsWith(nodeZipName))?.split(/\s+/)[0];
if (!nodeSha) throw new Error("không có checksum Node");
const nodeZip = join(CACHE, nodeZipName);
await download(`https://nodejs.org/dist/${nodeVer}/${nodeZipName}`, nodeZip, nodeSha);
pyzip("extract", nodeZip, join(STAGE, "runtime"), "node.exe");

step(`6/7 MongoDB ${MONGO_VERSION} (Windows x64, chỉ lấy mongod.exe)`);
const mongoZipName = `mongodb-windows-x86_64-${MONGO_VERSION}.zip`;
const mongoUrl = `https://fastdl.mongodb.org/windows/${mongoZipName}`;
const mongoSha = (await fetchText(`${mongoUrl}.sha256`)).trim().split(/\s+/)[0];
const mongoZip = join(CACHE, mongoZipName);
await download(mongoUrl, mongoZip, mongoSha);
pyzip("extract", mongoZip, join(STAGE, "runtime"), "mongod.exe", "*.dll");

step("7/7 Launcher, hướng dẫn, nén zip");
cpSync(join(HERE, "launcher.cjs"), join(STAGE, "launcher.cjs"));
const crlf = (s) => s.replace(/\r?\n/g, "\r\n");
writeFileSync(join(STAGE, "Lucy.vbs"), crlf(`' Bấm đúp để chơi Lucy (chạy ẩn, không hiện cửa sổ đen)
Set fso = CreateObject("Scripting.FileSystemObject")
dir = fso.GetParentFolderName(WScript.ScriptFullName)
Set sh = CreateObject("WScript.Shell")
sh.CurrentDirectory = dir
sh.Run """" & dir & "\\runtime\\node.exe"" """ & dir & "\\launcher.cjs""", 0, False
`));
writeFileSync(join(STAGE, "Lucy.bat"), crlf(`@echo off
chcp 65001 >nul
cd /d "%~dp0"
set LUCY_VERBOSE=1
echo Dang bat Lucy... (dong cua so nay se tat Lucy)
runtime\\node.exe launcher.cjs
if errorlevel 1 pause
`));
writeFileSync(join(STAGE, "Dung-Lucy.bat"), crlf(`@echo off
cd /d "%~dp0"
runtime\\node.exe launcher.cjs --stop
`));
writeFileSync(join(STAGE, "HUONG-DAN.txt"), "\uFEFF" + crlf(`LUCY — Học từ vựng TOEIC như chơi game (bản Windows, chơi offline)
Phiên bản ${version}

CÁCH DÙNG
1. Giải nén cả thư mục này (chuột phải → Extract All...). Đừng chạy trực tiếp trong file .zip.
2. Bấm đúp Lucy.vbs. Lần đầu mất khoảng 30 giây để chuẩn bị dữ liệu, sau đó game tự mở.
3. Tạo tài khoản (email + mật khẩu tự đặt, chỉ lưu trên máy bạn) rồi chơi.
4. Thoát: đóng cửa sổ Lucy là xong. Nếu cần dừng thủ công: bấm đúp Dung-Lucy.bat.

NẾU WINDOWS CẢNH BÁO
- "Windows protected your PC" → bấm More info → Run anyway (file chưa ký số).
- Phần mềm diệt virus có thể chặn runtime\\mongod.exe hoặc node.exe: hãy cho phép thư mục Lucy.
- Báo lỗi về cơ sở dữ liệu: cài "Microsoft Visual C++ Redistributable 2015-2022" (x64) rồi thử lại.

DỮ LIỆU CỦA BẠN
- Lưu ở %LOCALAPPDATA%\\Lucy (tiến độ, Xu, vật phẩm). Cập nhật bản mới chỉ cần giải nén đè lên thư mục cũ, dữ liệu vẫn còn.
- Nhật ký gỡ lỗi: %LOCALAPPDATA%\\Lucy\\log

BẢN QUYỀN
- Node.js (MIT), MongoDB Community Server (SSPL) chạy cục bộ trên máy bạn, các thư viện mã nguồn mở khác trong thư mục app\\node_modules.
- Nội dung học: xem mục "Nguồn & giấy phép" trong app.
`));

rmSync(join(DIST, "Lucy-Windows.zip"), { force: true });
const out = spawnSync("python3", [join(HERE, "pyzip.py"), "pack", STAGE, join(DIST, "Lucy-Windows.zip"), "Lucy"], { encoding: "utf8" });
if (out.status !== 0) { console.error(out.stderr); process.exit(1); }
console.log(out.stdout.trim());
const m = /sha256=(\w+) size=(\d+)/.exec(out.stdout);
writeFileSync(join(DIST, "Lucy-Windows.json"), JSON.stringify({ version, sha256: m[1], size: Number(m[2]), built_at: new Date().toISOString(), node: nodeVer, mongod: MONGO_VERSION }, null, 2));

// đường dẫn dài nhất (Windows giới hạn 260 ký tự nếu chưa bật long path); cộng ~70 ký tự cho thư mục giải nén
let longest = ""; const walk = (b) => { for (const e of readdirSync(b, { withFileTypes: true })) { const p = join(b, e.name); if (e.isDirectory()) walk(p); else if (relative(STAGE, p).length > longest.length) longest = relative(STAGE, p); } }; walk(STAGE);
console.log(`\nĐường dẫn dài nhất trong gói: ${longest.length} ký tự (+ thư mục giải nén)${longest.length > 170 ? " ⚠ có thể vượt giới hạn 260 ký tự nếu giải nén vào thư mục sâu" : ""}`);
console.log(`✓ Xong: ${join(DIST, "Lucy-Windows.zip")} (${Math.round(statSync(join(DIST, "Lucy-Windows.zip")).size / 1048576)} MB)`);
