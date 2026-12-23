/** E2E qua HTTP thật (cần server đang chạy: BASE_URL, mặc định http://localhost:3100). */
import { buildStagePlan } from "@lucy/game-engine";

const BASE = process.env.BASE_URL ?? "http://localhost:3100";
let cookies: Record<string, string> = {};
let failed = 0;
const ok = (cond: unknown, msg: string) => { if (!cond) { failed++; console.error("  ✗", msg); } else console.log("  ✓", msg); };

async function call(path: string, method = "GET", body?: unknown, headers: Record<string, string> = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: { "content-type": "application/json", origin: BASE, cookie: Object.entries(cookies).map(([k, v]) => `${k}=${v}`).join("; "), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: "manual",
  });
  for (const c of res.headers.getSetCookie()) {
    const [kv] = c.split(";"); const [k, v] = kv!.split("=");
    if (/Max-Age=0/i.test(c) || !v) delete cookies[k!]; else cookies[k!] = v;
  }
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json: json as any, headers: res.headers };
}

const email = `e2e_${Date.now()}@test.dev`;
console.log("health");
ok((await call("/api/health")).json.ok === true, "DB up");

console.log("bảo mật");
const home = await fetch(BASE + "/");
ok(home.headers.get("content-security-policy")?.includes("frame-ancestors 'none'"), "CSP có mặt");
ok(home.headers.get("x-content-type-options") === "nosniff", "nosniff");
ok((await call("/api/me")).status === 401, "chưa đăng nhập → 401");
ok((await call("/api/auth/register", "POST", { email, password: "password123", display_name: "E2E", accept_terms: true }, { origin: "https://evil.example" })).status === 403, "Origin lạ bị chặn khi ghi");
ok((await call("/api/auth/register", "POST", { email, password: "short", display_name: "E2E", accept_terms: true })).status === 422, "mật khẩu ngắn → 422");
ok((await call("/api/auth/register", "POST", { email, password: "password123", display_name: "E2E", accept_terms: false })).status === 422, "không đồng ý điều khoản → 422");

console.log("đăng ký + onboarding");
const reg = await call("/api/auth/register", "POST", { email, password: "password123", display_name: "E2E", accept_terms: true });
ok(reg.status === 200 && cookies.lucy_at && cookies.lucy_rt, "đăng ký trả cookie");
ok((await call("/api/auth/register", "POST", { email, password: "password123", display_name: "E2E", accept_terms: true })).status === 422, "email trùng bị từ chối");
await call("/api/me/onboarding", "POST", {});
await call("/api/me/onboarding", "POST", {});
let me = (await call("/api/me")).json;
ok(me.wallet.coins === 50 && me.equipped[0]?.sku === "HAT_WOOL", "quà tân thủ: 50 Xu + Mũ len tự trang bị (không nhân đôi)");

console.log("refresh xoay vòng");
const oldRt = cookies.lucy_rt!;
ok((await call("/api/auth/refresh", "POST")).status === 200, "refresh OK");
ok(cookies.lucy_rt !== oldRt, "refresh token đã xoay");
const reuse = { ...cookies }; cookies = { lucy_rt: oldRt };
ok((await call("/api/auth/refresh", "POST")).status === 401, "dùng lại refresh token cũ → 401");
cookies = reuse;

console.log("chơi một bài");
const start = (await call("/api/lessons/start", "POST", {})).json;
ok(start.lesson?.words?.length === 15, "start trả 15 từ");
const again = (await call("/api/lessons/start", "POST", {})).json;
ok(again.resumed === true && again.session_id === start.session_id, "bấm Chơi lại → tiếp tục phiên");
const planOf = (i: number) => buildStagePlan({ lesson: { lesson_id: start.lesson.lesson_id, words: start.lesson.words }, reviewWords: start.review_words, bank: new Map(start.bank.map((b: any) => [b.word_id, b])), seed: start.seed, stageIdx: i, reviewCapSession: 5 });

const forged = await call("/api/lessons/submit-stage", "POST", { session_id: start.session_id, stage_idx: 1, attempt_id: "x", answers: [] });
ok(forged.status === 422, "nộp chặng 2 khi chưa xong chặng 1 → bị từ chối");
const noChest = await call("/api/lessons/claim-chest", "POST", { session_id: start.session_id });
ok(noChest.status === 409, "mở rương khi chưa đủ 3 chặng → 409");

const r0 = await call("/api/lessons/submit-stage", "POST", { session_id: start.session_id, stage_idx: 0, attempt_id: "a", answers: planOf(0).map((q) => ({ qid: q.qid, value: q.answer })) });
ok(r0.json.xp_gained === 110 && r0.json.coins_gained === 20, "chặng 1 (6 câu, hoàn hảo): +110 XP, +20 Xu");
const dup = await Promise.all(Array.from({ length: 10 }, () => call("/api/lessons/submit-stage", "POST", { session_id: start.session_id, stage_idx: 0, attempt_id: "a", answers: planOf(0).map((q) => ({ qid: q.qid, value: q.answer })) })));
ok(dup.every((d) => d.status === 200) && dup.every((d) => d.json.replayed), "10 request lặp song song → đều trả kết quả cũ");
for (const i of [1, 2]) await call("/api/lessons/submit-stage", "POST", { session_id: start.session_id, stage_idx: i, attempt_id: "a", answers: planOf(i).map((q) => ({ qid: q.qid, value: q.answer })) });
const chest = await call("/api/lessons/claim-chest", "POST", { session_id: start.session_id });
const mult = chest.json.chest?.mult ?? 1;
ok(["BRONZE", "GOLD", "LEGEND"].includes(chest.json.chest?.id) && chest.json.xp_gained === Math.round(30 * mult) && chest.json.coins_gained === Math.round(40 * mult), `rương ${chest.json.chest?.id} ×${mult}: +${Math.round(30 * mult)} XP, +${Math.round(40 * mult)} Xu (chính xác ≥ 90%)`);
const chestAgain = await call("/api/lessons/claim-chest", "POST", { session_id: start.session_id });
ok(chestAgain.json.replayed === true && chestAgain.json.chest?.id === chest.json.chest.id, "mở rương lần nữa → cùng loại rương, không cộng thêm");
me = (await call("/api/me")).json;
ok(me.level.total_xp === 330 + chest.json.xp_gained && me.level.level === 3, `tổng ${330 + chest.json.xp_gained} XP → Level 3`);
ok(me.wallet.coins === 50 + 60 + chest.json.coins_gained + 20 + 50, "Xu = 50 chào mừng + 60 chặng + rương + 20 mục tiêu ngày + 50 quà Lv2–3");
ok(me.streak.current === 1 && me.daily.coins_earned === 60 + chest.json.coins_gained && me.daily.xp_earned === me.level.total_xp, "streak 1; Xu/XP hôm nay khớp (quà không tính vào trần)");
const homeRes = (await call("/api/home")).json;
ok(homeRes.goal?.done === true && homeRes.week?.length === 7 && homeRes.week.at(-1).done === true && homeRes.zones?.some((z: any) => z.played >= 1), "/api/home: mục tiêu ngày đạt, tuần có hôm nay, vùng có tiến độ");

console.log("cửa hàng & kho đồ");
const shop = (await call("/api/shop/items")).json;
ok(shop.items.length >= 19 && shop.items.every((i: any) => typeof i.price_coins === "number"), "danh mục ≥ 19 món đang bán");
const key = "e2e-purchase-" + Date.now();
const buy = await call("/api/shop/purchase", "POST", { sku: "HAT_BOW", price_coins: 1, idempotency_key: key });
ok(buy.status === 200 && buy.json.spent === 60, "mua Nơ bướm −60 Xu (giá client gửi = 1 bị bỏ qua, giá lấy từ server)");
const buy2 = await call("/api/shop/purchase", "POST", { sku: "HAT_BOW", idempotency_key: key });
ok(buy2.status === 200 && buy2.json.replayed === true, "gửi lại cùng key → không trừ Xu lần nữa");
ok((await call("/api/shop/purchase", "POST", { sku: "HAT_BOW", idempotency_key: key + "b" })).json.error?.code === "ALREADY_OWNED", "mua món đã có → ALREADY_OWNED");
ok((await call("/api/shop/purchase", "POST", { sku: "PET_DRAGON", idempotency_key: key + "c" })).json.error?.code === "LEVEL_TOO_LOW", "món Lv16 khi đang Lv3 → LEVEL_TOO_LOW");
const coinsNow = (await call("/api/me")).json.wallet.coins;
const pricey = shop.items.filter((i: any) => i.min_level <= 3 && i.price_coins > coinsNow && !i.owned).sort((a: any, b: any) => a.price_coins - b.price_coins)[0];
if (pricey) ok((await call("/api/shop/purchase", "POST", { sku: pricey.sku, idempotency_key: key + "d" })).json.error?.code === "INSUFFICIENT_FUNDS", `thiếu Xu (${coinsNow} < ${pricey.price_coins}) → INSUFFICIENT_FUNDS, ví không âm`);
else ok(true, "thiếu Xu: bỏ qua (người chơi mới đã đủ Xu mua mọi món ở level này)");
ok((await call("/api/inventory/equip", "POST", { sku: "HAT_BOW" })).status === 200, "trang bị Nơ bướm");
const inv = (await call("/api/inventory")).json;
ok(inv.items.filter((i: any) => i.slot === "OUTFIT" && i.is_equipped).length === 1, "mỗi slot chỉ 1 món đang mặc");
ok((await call("/api/inventory/equip", "POST", { sku: "PET_DRAGON" })).status === 404, "không trang bị được món chưa có");
me = (await call("/api/me")).json;
ok(me.wallet.coins === coinsNow, `ví cuối = ${coinsNow} (không bị trừ khi mua thất bại)`);

console.log("đăng xuất");
await call("/api/auth/logout", "POST");
ok((await call("/api/me")).status === 401, "sau đăng xuất → 401");

if (failed) { console.error(`\n${failed} kiểm tra thất bại`); process.exit(1); }
console.log("\n✓ E2E smoke: tất cả đạt");
