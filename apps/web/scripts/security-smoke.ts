/** US-10.6: kiểm tra bảo mật qua HTTP thật. Cần server đang chạy: BASE_URL (mặc định http://localhost:3100). */
import { connect } from "./_env";

const BASE = process.env.BASE_URL ?? "http://localhost:3100";
let failed = 0;
const ok = (c: unknown, m: string) => { if (!c) { failed++; console.error("  ✗", m); } else console.log("  ✓", m); };

class Client {
  cookies: Record<string, string> = {};
  async call(path: string, method = "GET", body?: unknown, headers: Record<string, string> = {}) {
    const r = await fetch(BASE + path, { method, redirect: "manual", headers: { "content-type": "application/json", origin: BASE, cookie: Object.entries(this.cookies).map(([k, v]) => `${k}=${v}`).join("; "), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
    for (const c of r.headers.getSetCookie()) { const [kv] = c.split(";"); const [k, v] = kv!.split("="); if (/Max-Age=0/i.test(c) || !v) delete this.cookies[k!]; else this.cookies[k!] = v; }
    return { status: r.status, json: (await r.json().catch(() => ({}))) as any, headers: r.headers };
  }
}
const mk = async (tag: string) => { const c = new Client(); const email = `sec_${tag}_${Date.now()}@test.dev`; const r = await c.call("/api/auth/register", "POST", { email, password: "Sup3r-secret-pw", display_name: `Sec ${tag}`, accept_terms: true }); if (r.status !== 200) throw new Error("register " + JSON.stringify(r.json)); await c.call("/api/me/onboarding", "POST", {}); return { c, email, id: (await c.call("/api/me")).json.id as string }; };

console.log("header bảo mật (snapshot)");
for (const path of ["/", "/terms", "/api/health"]) {
  const h = (await fetch(BASE + path)).headers;
  ok(h.get("content-security-policy")?.includes("default-src 'self'") && h.get("content-security-policy")?.includes("object-src 'none'"), `${path}: CSP default-src 'self' + object-src 'none'`);
  ok(h.get("content-security-policy")?.includes("frame-ancestors 'none'"), `${path}: chống clickjacking`);
  ok(/max-age=\d{7,}/.test(h.get("strict-transport-security") ?? ""), `${path}: HSTS`);
  ok(h.get("x-content-type-options") === "nosniff" && h.get("referrer-policy") === "strict-origin-when-cross-origin", `${path}: nosniff + referrer-policy`);
  ok(/camera=\(\)/.test(h.get("permissions-policy") ?? ""), `${path}: permissions-policy`);
  ok(!h.get("x-powered-by"), `${path}: không lộ X-Powered-By`);
}
const csp = (await fetch(BASE + "/")).headers.get("content-security-policy")!;
ok(!/script-src[^;]*(youtube|https:)/.test(csp), "CSP: script-src không mở cho domain ngoài");
ok(/frame-src https:\/\/www\.youtube-nocookie\.com(;|$)/.test(csp), "CSP: chỉ nhúng youtube-nocookie");
ok((await fetch(BASE + "/sw.js")).headers.get("cache-control")?.includes("no-cache"), "sw.js không bị cache lâu");

console.log("xác thực & CSRF");
const anon = new Client();
for (const p of ["/api/me", "/api/zones", "/api/inventory", "/api/shop/items", "/api/feedback", "/api/leaderboard", "/api/admin/lessons", "/api/admin/metrics", "/api/me/export", "/api/exam", "/api/exam/tasks?mode=SPEAKING&minutes=10"]) ok((await anon.call(p)).status === 401, `GET ${p} khi chưa đăng nhập → 401`);
const CS = await mk("csrf"); // dùng lại một người dùng (giới hạn đăng ký 10/giờ/IP)
for (const [p, b] of [["/api/shop/purchase", { sku: "HAT_BOW", idempotency_key: "k-1234567890" }], ["/api/lessons/start", {}], ["/api/events", { events: [{ name: "shop_viewed" }] }], ["/api/reports", { word_id: "x", kind: "TYPO" }], ["/api/life/command", { text: "Sit down.", key: "k-1234567890" }], ["/api/me/settings", { music: false }]] as const) {
  const A = CS;
  ok((await A.c.call(p, p === "/api/me/settings" ? "PATCH" : "POST", b, { origin: "https://evil.example" })).status === 403, `POST ${p} với Origin lạ → 403`);
  const noOrigin = await fetch(BASE + p, { method: p === "/api/me/settings" ? "PATCH" : "POST", headers: { "content-type": "application/json", cookie: Object.entries(A.c.cookies).map(([k, v]) => `${k}=${v}`).join("; ") }, body: JSON.stringify(b) });
  ok(noOrigin.status === 403, `POST ${p} thiếu Origin → 403`);
}

console.log("IDOR / cô lập dữ liệu giữa người dùng");
const A = await mk("a"), B = await mk("b");
const sa = (await A.c.call("/api/lessons/start", "POST", {})).json;
ok(sa.session_id, "A bắt đầu bài");
const steal = await B.c.call("/api/lessons/submit-stage", "POST", { session_id: sa.session_id, stage_idx: 0, attempt_id: "x-1", answers: [] });
ok(steal.status === 404, "B nộp chặng vào phiên của A → 404 (không lộ tồn tại)");
ok((await B.c.call("/api/lessons/claim-chest", "POST", { session_id: sa.session_id })).status === 404, "B mở rương phiên của A → 404");
const startB = (await B.c.call("/api/lessons/start", "POST", {})).json;
ok(startB.session_id !== sa.session_id, "mỗi người có phiên riêng");
ok((await B.c.call("/api/me")).json.id === B.id && (await B.c.call("/api/me")).json.email === B.email, "/api/me luôn là của chính mình");
const ex = await A.c.call("/api/exam/start", "POST", { section: "P5", minutes: 10 });
ok(ex.status === 200 && ex.json.sets.length > 0 && !/"(answer|note|why|evidence|key)"/.test(JSON.stringify(ex.json)), "đề phát về máy không kèm đáp án hay giải thích");
ok((await B.c.call("/api/exam/finish", "POST", { run_id: ex.json.run_id, answers: [] })).status === 404, "B nộp bài thi của A → 404");
const od = await A.c.call("/api/life/start", "POST", { kind: "ORDERS" });
ok(od.status === 200 && od.json.orders.length > 0, "A bắt đầu thử thách ra lệnh");
ok((await B.c.call("/api/life/finish", "POST", { run_id: od.json.run_id, answers: [] })).status === 404, "B nộp thử thách của A → 404");
const aInv = (await A.c.call("/api/inventory")).json.items, bInv = (await B.c.call("/api/inventory")).json.items;
ok(JSON.stringify(aInv.map((i: any) => i.sku).sort()) === JSON.stringify(bInv.map((i: any) => i.sku).sort()) && !JSON.stringify(bInv).includes(A.id), "kho đồ không lẫn dữ liệu người khác");
ok(!JSON.stringify((await B.c.call("/api/me/export")).json).includes(A.email), "export của B không chứa dữ liệu của A");
const lb = await B.c.call("/api/leaderboard");
ok(lb.status === 403 || lb.status === 404 || !JSON.stringify(lb.json).includes("@"), "bảng xếp hạng không lộ email (hoặc đang tắt)");

console.log("quyền admin");
for (const [m, p, b] of [["GET", "/api/admin/lessons"], ["GET", "/api/admin/metrics"], ["GET", "/api/admin/audit"], ["GET", "/api/admin/reports"], ["GET", "/api/admin/feedback"], ["GET", "/api/admin/shop"], ["GET", `/api/admin/users?email=${A.email}`], ["POST", "/api/admin/users", { do: "adjust", user_id: A.id, delta: 9999, reason: "tự cộng tiền" }], ["POST", "/api/admin/shop", { sku: "HACK" }], ["POST", "/api/admin/reports", { word_id: "x", status: "FIXED" }], ["POST", "/api/admin/lessons/L001/action", { do: "publish" }], ["PATCH", "/api/admin/lessons/L001/words/L001_w01", { meaning_vi: "hack" }]] as [string, string, unknown][]) {
  const r = await B.c.call(p, m, b);
  ok(r.status === 403, `${m} ${p.split("?")[0]} bởi user thường → 403`);
}
ok((await B.c.call("/api/me")).json.role === "user" && (await B.c.call("/api/me/settings", "PATCH", { role: "admin" })).status !== 500, "không thể tự nâng quyền qua settings");
ok((await B.c.call("/api/me")).json.role === "user", "role vẫn là user sau khi thử tự nâng quyền");
ok((await B.c.call("/api/me")).json.wallet.coins === 50, "ví không đổi sau khi thử adjust");

console.log("chống dò tài khoản & brute force");
const f1 = await anon.call("/api/auth/forgot", "POST", { email: A.email });
const f2 = await anon.call("/api/auth/forgot", "POST", { email: "khong-ton-tai-" + Date.now() + "@test.dev" });
ok(f1.status === 200 && f2.status === 200 && JSON.stringify(f1.json) === JSON.stringify(f2.json), "forgot: cùng phản hồi cho email có/không tồn tại");
const l1 = await anon.call("/api/auth/login", "POST", { email: A.email, password: "sai-mat-khau-1" });
const l2 = await anon.call("/api/auth/login", "POST", { email: "khong-ton-tai@test.dev", password: "sai-mat-khau-1" });
ok(l1.status === 401 && l2.status === 401 && l1.json.error.message === l2.json.error.message, "login sai: cùng thông báo cho email có/không tồn tại");
ok((await anon.call("/api/auth/reset", "POST", { token: "x".repeat(43), password: "Moi-mat-khau-1" })).status === 422, "token reset giả → 422");
// SEC-1: giới hạn 8 lần/15 phút theo (IP, email) — email riêng của lượt này nên không ảnh hưởng người khác
const brute = `brute-${Date.now()}@test.dev`;
const bruteCodes: number[] = [];
for (let i = 0; i < 9; i++) bruteCodes.push((await anon.call("/api/auth/login", "POST", { email: brute, password: "sai-mat-khau-" + i })).status);
ok(bruteCodes.slice(0, 8).every((c) => c === 401) && bruteCodes[8] === 429, `brute-force: 8 lần sai đều 401, lần 9 bị chặn 429 (nhận ${bruteCodes.join(",")})`);
ok((await anon.call("/api/auth/register", "POST", { email: `x${Date.now()}@mailinator.com`, password: "Sup3r-secret-pw", display_name: "Tmp", accept_terms: true })).status === 422, "email dùng một lần bị từ chối");

console.log("dữ liệu đầu vào độc hại");
// payload dài 28 ký tự bị giới hạn tên (≤ 20) chặn ngay → phải 422, không phải 500
const longXss = await B.c.call("/api/me/settings", "PATCH", { display_name: "<img src=x onerror=alert(1)>" });
ok(longXss.status === 422, "tên quá dài (payload XSS 28 ký tự) → 422, không phải 500");
// payload ≤ 20 ký tự: được lưu như chữ thường; việc hiển thị an toàn được chứng minh ở Playwright e2e/xss.spec.ts
const xss = await B.c.call("/api/me/settings", "PATCH", { display_name: "<svg onload=X=1>" });
ok(xss.status === 200 && (await B.c.call("/api/me")).json.display_name === "<svg onload=X=1>", "tên ≤ 20 ký tự chứa HTML được lưu nguyên dạng chữ (thoát HTML ở lớp hiển thị)");
ok((await B.c.call("/api/me/settings", "PATCH", { toeic_target: { $ne: null } })).status === 422, "NoSQL operator trong body bị từ chối (zod)");
ok((await B.c.call("/api/auth/login", "POST", { email: { $gt: "" }, password: { $gt: "" } })).status === 422, "NoSQL injection ở login → 422");
const say = (text: unknown, c = B.c) => c.call("/api/life/command", "POST", { text, key: `sec-${Date.now()}-${Math.random()}` });
ok((await say({ $gt: "" })).status === 422 && (await say("x".repeat(5_000))).status === 422 && (await say("<img src=x onerror=alert(1)>")).status === 422, "lệnh cho Lucy: object, câu quá dài, HTML đều → 422");
ok((await say("Sit down.", anon)).status === 401 && (await say("Sit down.")).status === 200, "lệnh cho Lucy: chưa đăng nhập → 401, câu đúng → 200");
ok((await B.c.call("/api/events", "POST", { events: Array.from({ length: 21 }, () => ({ name: "shop_viewed" })) })).status === 422, "events: tối đa 20/lô");

console.log("đối soát sau kiểm thử");
const db = await connect();
const { reconcileWallets } = await import("../src/server/wallet");
ok((await reconcileWallets(db)).length === 0, "ví khớp sổ cái (0 lệch)");
await db.client.close();

if (failed) { console.error(`\n✗ ${failed} kiểm tra bảo mật thất bại`); process.exit(1); }
console.log("\n✓ Security smoke: tất cả đạt");
