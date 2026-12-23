/**
 * US-10.7: kiểm thử tải bằng Node (không cần k6). Tạo N người dùng trực tiếp ở tầng server, cấp access token,
 * rồi mỗi "người chơi ảo" lặp: lessons/start → 3× submit-stage (đáp án đúng, dựng bằng game-engine) → claim-chest.
 * Song song chạy kịch bản MUA: nhiều yêu cầu cùng (user, món) cùng lúc, kiểm tra không sở hữu kép / không âm Xu.
 *
 *   BASE_URL=http://localhost:3100 pnpm --filter web exec tsx scripts/loadtest.ts --users 200 --rps 50 --seconds 120
 *   ... --emit-tokens ../../load/tokens.json   # chỉ tạo user + token cho k6 rồi thoát
 */
import { writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { buildStagePlan } from "@lucy/game-engine";
import { ObjectId } from "mongodb";
import { connect } from "./_env";
import { register, signAccess } from "../src/server/auth";
import { completeOnboarding } from "../src/server/users";
import { adjustCoins } from "../src/server/admin";

const arg = (n: string, d: string) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1]! : d; };
const BASE = process.env.BASE_URL ?? "http://localhost:3100";
const USERS = Number(arg("users", "200")), RPS = Number(arg("rps", "50")), SECONDS = Number(arg("seconds", "60"));
const EMIT = arg("emit-tokens", "");

const db = await connect();
const tag = randomBytes(3).toString("hex");
console.log(`tạo ${USERS} người dùng…`);
const users: { id: string; tok: string }[] = [];
for (let i = 0; i < USERS; i++) {
  const { user } = await register(db, { email: `load_${tag}_${i}@test.dev`, password: "Sup3r-secret-pw", display_name: `Load ${i}`.slice(0, 20) });
  await completeOnboarding(db, user._id);
  users.push({ id: String(user._id), tok: await signAccess(user) });
}
if (EMIT) { writeFileSync(EMIT, JSON.stringify(users)); console.log("đã ghi token →", EMIT); process.exit(0); }

const lat: Record<string, number[]> = {};
const errs: Record<string, number> = {};
let total = 0, failed = 0;
async function call(u: { tok: string }, name: string, path: string, body?: unknown) {
  const t = performance.now();
  let status = 0, json: any = {};
  try {
    const r = await fetch(BASE + path, { method: body === undefined ? "GET" : "POST", headers: { "content-type": "application/json", origin: BASE, cookie: `lucy_at=${u.tok}` }, body: body === undefined ? undefined : JSON.stringify(body) });
    status = r.status; json = await r.json().catch(() => ({}));
  } catch { status = 0; }
  (lat[name] ??= []).push(performance.now() - t);
  total++;
  if (status >= 500 || status === 0) { failed++; errs[`${name}:${status}`] = (errs[`${name}:${status}`] ?? 0) + 1; }
  return { status, json };
}

// token bucket đơn giản: giữ tổng tốc độ ≈ RPS
const gap = 1000 / RPS; let nextAt = performance.now();
async function pace() { const now = performance.now(); nextAt = Math.max(nextAt + gap, now); const w = nextAt - now; if (w > 0) await new Promise((r) => setTimeout(r, w)); }
const stopAt = Date.now() + SECONDS * 1000;
const lessonsDone = { n: 0 };

async function player(u: { id: string; tok: string }) {
  while (Date.now() < stopAt) {
    await pace(); const s = await call(u, "lessons/start", "/api/lessons/start", {});
    if (s.status !== 200) { await new Promise((r) => setTimeout(r, 200)); continue; }
    const st = s.json;
    for (let i = 0; i < 3 && Date.now() < stopAt; i++) {
      const plan = buildStagePlan({ lesson: { lesson_id: st.lesson.lesson_id, words: st.lesson.words }, reviewWords: st.review_words, bank: new Map(st.bank.map((b: any) => [b.word_id, b])), seed: st.seed, stageIdx: i, reviewCapSession: 5 });
      await pace(); await call(u, "submit-stage", "/api/lessons/submit-stage", { session_id: st.session_id, stage_idx: i, attempt_id: `${st.session_id}-${i}`, answers: plan.map((q) => ({ qid: q.qid, value: q.answer, ms: 800 })) });
    }
    await pace(); const c = await call(u, "claim-chest", "/api/lessons/claim-chest", { session_id: st.session_id });
    if (c.status === 200) lessonsDone.n++;
  }
}

// kịch bản mua: cùng user cùng món, bắn song song (khác idempotency_key để thử "double-spend" thật)
const buyers = users.slice(0, Math.min(20, users.length));
const loadAdmin = new ObjectId();
for (const u of buyers) await adjustCoins(db, loadAdmin, new ObjectId(u.id), 1000, "kiểm thử tải US-10.7");
let buyOk = 0, buyDup = 0, buyOther = 0;
async function buyStorm() {
  for (const u of buyers) {
    const rs = await Promise.all(Array.from({ length: 10 }, (_, k) => call(u, "purchase", "/api/shop/purchase", { sku: "HAT_BOW", idempotency_key: `load-${tag}-${u.id}-${k}` })));
    for (const r of rs) { if (r.status === 200 && !r.json.replayed) buyOk++; else if (r.json?.error?.code === "ALREADY_OWNED") buyDup++; else buyOther++; }
  }
}

console.log(`tải: ${USERS} người chơi ảo, ~${RPS} req/s, ${SECONDS}s…`);
const t0 = Date.now();
await Promise.all([...users.map(player), (async () => { await new Promise((r) => setTimeout(r, 2000)); await buyStorm(); })()]);
const secs = (Date.now() - t0) / 1000;

const pct = (a: number[], p: number) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))] ?? 0; };
console.log(`\n${total} request trong ${secs.toFixed(0)}s = ${(total / secs).toFixed(1)} req/s; ${lessonsDone.n} bài hoàn tất; lỗi 5xx/mạng: ${failed} (${((failed / total) * 100).toFixed(2)}%)`);
for (const [k, a] of Object.entries(lat)) console.log(`  ${k.padEnd(13)} n=${String(a.length).padStart(6)}  p50=${pct(a, .5).toFixed(0)}ms  p95=${pct(a, .95).toFixed(0)}ms  p99=${pct(a, .99).toFixed(0)}ms`);
if (Object.keys(errs).length) console.log("  lỗi:", errs);

console.log("\nmua song song (20 user × 10 yêu cầu cùng món):", { thanh_cong: buyOk, da_so_huu: buyDup, khac: buyOther });
const ids = buyers.map((u) => new ObjectId(u.id));
const owners = await db.c.user_inventory.aggregate([{ $match: { user_id: { $in: ids }, sku: "HAT_BOW" } }, { $group: { _id: "$user_id", n: { $sum: 1 } } }]).toArray();
const dupOwn = owners.filter((o) => (o["n"] as number) > 1).length;
const neg = await db.c.users.countDocuments({ _id: { $in: ids }, "wallet.coins": { $lt: 0 } });
console.log(`  sở hữu kép: ${dupOwn} (phải 0) | ví âm: ${neg} (phải 0) | mỗi user đúng 1 món: ${owners.length === buyers.length}`);
const p95 = pct(lat["lessons/start"] ?? [], .95), p95s = pct(lat["submit-stage"] ?? [], .95);
const pass = failed / total < 0.005 && p95 < 200 && p95s < 200 && dupOwn === 0 && neg === 0;
console.log(pass ? "\n✓ đạt ngưỡng US-10.7 (p95<200ms, lỗi<0,5%, không sở hữu kép/ví âm) trong điều kiện chạy này" : "\n✗ CHƯA đạt ngưỡng — xem số liệu ở trên");
process.exit(pass ? 0 : 1);
