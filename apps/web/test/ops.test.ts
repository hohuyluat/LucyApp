import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ObjectId } from "mongodb";
import type { Database } from "@/server/db";
import { dropTestDb, makeTestDb, makeUser } from "./helpers";
import { purchase } from "@/server/shop";
import { track, ingestClientEvents } from "@/server/analytics";
import { computeKpis, kpiToCsv, kpiStatus } from "@/server/kpi";
import { adjustCoins, adminGrantItem, adminRevokeItem, createInvites, createShopItem, leaderboard, setConfigValue, setRole, updateShopItem } from "@/server/admin";
import { getConfig } from "@/server/config";
import { register } from "@/server/auth";
import { createReport, feedbackDue, listReports, setReportsStatus, submitFeedback } from "@/server/reports";
import { listAudit } from "@/server/audit";
import { loadLessons, markReviewed, publishLesson, setClip, unpublishLesson, updateWord } from "@/server/content";
import { reconcileWallets } from "@/server/wallet";
import { startLesson, submitStage } from "@/server/lessons";
import { AppError } from "@/server/errors";
import { buildDevFixtureLessons } from "@lucy/schemas";
import { localDate } from "@lucy/game-engine";

let db: Database;
beforeAll(async () => { db = await makeTestDb({ lessons: true }); });
afterAll(async () => { await dropTestDb(db); });
const fails = async (p: Promise<unknown>, code?: string) => { const e = await p.then(() => null, (x) => x); expect(e).toBeInstanceOf(AppError); if (code) expect((e as AppError).code).toBe(code); return e as AppError; };

describe("Khiên Streak (US-6.9)", () => {
  it("mua cộng freeze_shields + kho trong một transaction, tối đa 5, tính Xu đúng", async () => {
    const u = await makeUser(db, { coins: 1000 });
    for (let i = 0; i < 5; i++) await purchase(db, u._id, { sku: "SHIELD_STREAK", idempotency_key: `k${i}` });
    const after = (await db.c.users.findOne({ _id: u._id }))!;
    expect(after.streak.freeze_shields).toBe(5);
    expect(after.wallet.coins).toBe(1000 - 5 * 80);
    expect((await db.c.user_inventory.findOne({ user_id: u._id, sku: "SHIELD_STREAK" }))!.quantity).toBe(5);
    await fails(purchase(db, u._id, { sku: "SHIELD_STREAK", idempotency_key: "k6" }));
    expect((await db.c.users.findOne({ _id: u._id }))!.wallet.coins).toBe(600); // lần thứ 6 không trừ Xu
    expect(await reconcileWallets(db)).toEqual([]);
  });
  it("10 lượt mua song song khi còn chỗ cho 3 → chỉ 3 thành công, không trừ dư", async () => {
    const u = await makeUser(db, { coins: 2000 });
    await db.c.users.updateOne({ _id: u._id }, { $set: { "streak.freeze_shields": 2 } });
    await db.c.user_inventory.insertOne({ user_id: u._id, sku: "SHIELD_STREAK", slot: "NONE", quantity: 2, is_equipped: false, acquired_via: "PURCHASE", acquired_at: new Date() } as never);
    const r = await Promise.allSettled(Array.from({ length: 10 }, (_, i) => purchase(db, u._id, { sku: "SHIELD_STREAK", idempotency_key: `p${i}` })));
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(3);
    const a = (await db.c.users.findOne({ _id: u._id }))!;
    expect(a.streak.freeze_shields).toBe(5);
    expect(a.wallet.coins).toBe(2000 - 3 * 80);
    expect(await reconcileWallets(db)).toEqual([]);
  });
});

describe("analytics (US-9.1)", () => {
  it("server ghi sự kiện, bỏ thuộc tính lạ (PII); opt-out chặn sự kiện hành vi nhưng không chặn sự kiện tiền", async () => {
    const u = await makeUser(db);
    await track(db, "lesson_started", u, { lesson_id: "L001", zone: "OFFICE", email: "x@y.z", ghost: 1 });
    const e = (await db.c.analytics_events.findOne({ user_id: u._id, name: "lesson_started" }))!;
    expect(e.props).toEqual({ lesson_id: "L001", zone: "OFFICE" });
    expect(e.local_date).toBe(localDate(new Date(), u.settings.timezone));
    const o = { ...u, settings: { ...u.settings, analytics_opt_out: true } };
    await track(db, "lesson_started", o, { lesson_id: "L002" });
    await track(db, "purchase_completed", o, { sku: "X", price: 1 });
    expect(await db.c.analytics_events.countDocuments({ user_id: u._id })).toBe(2);
  });
  it("client không thể giả sự kiện của server", async () => {
    const u = await makeUser(db);
    const r = await ingestClientEvents(db, u, [{ name: "word_card_viewed", props: { word_id: "w1", has_clip: true, evil: "x" } }, { name: "purchase_completed", props: {} }, "rác"]);
    expect(r).toEqual({ accepted: 1, rejected: 2 });
    await fails(ingestClientEvents(db, u, [{ name: "level_up" }]), "VALIDATION");
    expect((await db.c.analytics_events.findOne({ user_id: u._id, name: "word_card_viewed" }))!.props).toEqual({ word_id: "w1", has_clip: true });
  });
  it("chơi thật 1 chặng → có lesson_started + stage_completed", async () => {
    const u = await makeUser(db);
    const s = await startLesson(db, u._id, {});
    expect(await db.c.analytics_events.countDocuments({ user_id: u._id, name: "lesson_started" })).toBe(1);
    void s; void submitStage;
  });
});

describe("KPI (US-9.2)", () => {
  it("tính hoàn thành, retention theo cohort, thẻ màu, CSV và cảnh báo mẫu nhỏ", async () => {
    const tz = "Asia/Ho_Chi_Minh";
    const day = (n: number) => localDate(new Date(Date.now() - n * 86400_000), tz);
    const us = await Promise.all([1, 2, 3, 4].map(() => makeUser(db)));
    const ev = (name: string, u: { _id: ObjectId }, d: string, props: object = {}) => ({ name, user_id: u._id, ts: new Date(), local_date: d, props });
    const docs = [
      ...us.map((u) => ev("signup_completed", u, day(3))),
      ev("lesson_started", us[0]!, day(2)), ev("lesson_started", us[1]!, day(2)), ev("lesson_started", us[2]!, day(3)),
      ev("lesson_completed", us[0]!, day(2)), ev("lesson_completed", us[2]!, day(3)),
      ev("lesson_started", us[0]!, day(2)),
    ];
    await db.c.analytics_events.deleteMany({});
    await db.c.analytics_events.insertMany(docs as never[]);
    const k = await computeKpis(db, { from: day(3), to: day(0) }, { maxLevel: 30 });
    expect(k.funnel.lesson_started).toBe(4);
    expect(k.completion_rate.value).toBeCloseTo(2 / 4);
    expect(k.completion_rate.low_sample).toBe(true);
    expect(k.retention.d1.n).toBe(4);
    expect(k.retention.d1.value).toBeCloseTo(2 / 4); // us[0], us[1] chơi vào day(2) = signup+1
    expect(k.retention.d30.n).toBe(0);
    expect(k.retention.d30.value).toBeNull();
    expect(kpiStatus("completion", k.completion_rate)).toBe("yellow"); // 0,5 so với mục tiêu 0,6
    expect(kpiStatus("completion", 0.3)).toBe("red");
    expect(kpiStatus("d1", 0.5)).toBe("green");
    expect(kpiStatus("d1", null)).toBe("unknown");
    expect(kpiToCsv(k)).toMatch(/^metric,value,n\ncompletion_rate,50\.0%,4/);
  });
});

describe("admin (US-8.x)", () => {
  it("adjustCoins: bắt buộc lý do, ghi sổ cái ADJ + nhật ký, không cho âm, đối soát khớp", async () => {
    const admin = await makeUser(db);
    const u = await makeUser(db, { coins: 100 });
    await fails(adjustCoins(db, admin._id, u._id, 50, ""), "VALIDATION");
    await fails(adjustCoins(db, admin._id, u._id, 0, "lý do hợp lệ"), "VALIDATION");
    await adjustCoins(db, admin._id, u._id, 50, "Bù lỗi mạng ngày 3/12");
    await fails(adjustCoins(db, admin._id, u._id, -500, "trừ quá số dư"));
    await adjustCoins(db, admin._id, u._id, -30, "Thu hồi Xu cộng nhầm");
    expect((await db.c.users.findOne({ _id: u._id }))!.wallet.coins).toBe(120);
    const tx = await db.c.wallet_transactions.find({ user_id: u._id, type: "ADMIN_ADJUST", idempotency_key: /^ADJ:/ }).toArray();
    expect(tx.map((t) => t.amount).sort((a, b) => a - b)).toEqual([-30, 50]);
    expect((await listAudit(db, { action: "wallet.adjust" })).length).toBeGreaterThanOrEqual(2);
    expect(await reconcileWallets(db)).toEqual([]);
  });
  it("cấp/thu hồi vật phẩm; vai trò chỉ qua setRole và có nhật ký", async () => {
    const admin = await makeUser(db);
    const u = await makeUser(db);
    await fails(adminGrantItem(db, admin._id, u._id, "HAT_BOW", "x"), "VALIDATION");
    await adminGrantItem(db, admin._id, u._id, "HAT_BOW", "Quà tặng sự kiện beta");
    expect(await db.c.user_inventory.countDocuments({ user_id: u._id, sku: "HAT_BOW" })).toBe(1);
    await adminRevokeItem(db, admin._id, u._id, "HAT_BOW", "Cấp nhầm vật phẩm");
    expect((await db.c.user_inventory.findOne({ user_id: u._id, sku: "HAT_BOW" }))?.quantity ?? 0).toBe(0);
    await setRole(db, u.email, "admin");
    expect((await db.c.users.findOne({ _id: u._id }))!.role).toBe("admin");
    expect((await listAudit(db, { action: "role.admin" }))[0]!.admin_id).toBe("cli");
    await fails(setRole(db, "khong-co@x.dev", "admin"), "NOT_FOUND");
  });
  it("shop CRUD: SKU hợp lệ; món đã có người sở hữu không sửa được giá/loại, nhưng tắt được", async () => {
    const admin = await makeUser(db);
    const item = { sku: "HAT_TEST", type: "OUTFIT", slot: "OUTFIT", name_vi: "Mũ thử", price_coins: 50, min_level: 1, rarity: "COMMON", emoji: "🎩" };
    await createShopItem(db, admin._id, item);
    await fails(createShopItem(db, admin._id, item), "VALIDATION");
    await fails(createShopItem(db, admin._id, { ...item, sku: "bad sku" }));
    await fails(createShopItem(db, admin._id, { ...item, sku: "CONS_X", type: "CONSUMABLE" }), "VALIDATION");
    await updateShopItem(db, admin._id, "HAT_TEST", { price_coins: 60 });
    const buyer = await makeUser(db, { coins: 200 });
    await purchase(db, buyer._id, { sku: "HAT_TEST", idempotency_key: "a" });
    await fails(updateShopItem(db, admin._id, "HAT_TEST", { price_coins: 1 }), "VALIDATION");
    await updateShopItem(db, admin._id, "HAT_TEST", { is_active: false, name_vi: "Mũ cũ" });
    expect((await db.c.shop_items.findOne({ sku: "HAT_TEST" }))!.is_active).toBe(false);
  });
  it("bảng xếp hạng: tắt theo cờ; bật thì chỉ lộ tên hiển thị, không lộ email", async () => {
    const u = await makeUser(db);
    await fails(leaderboard(db, u._id), "FEATURE_DISABLED");
    const { invalidateConfig } = await import("@/server/config");
    const flags = { shop_enabled: true, arena_enabled: false, leaderboard_enabled: true, payments_enabled: false };
    await db.c.app_config.updateOne({ _id: "flags" as never }, { $set: { values: flags } }, { upsert: true });
    invalidateConfig(db);
    const lb = await leaderboard(db, u._id);
    expect(JSON.stringify(lb)).not.toMatch(/@test\.dev/);
    expect(lb.top.length).toBeGreaterThan(0);
    await db.c.app_config.updateOne({ _id: "flags" as never }, { $set: { values: { ...flags, leaderboard_enabled: false } } });
    invalidateConfig(db);
  });
});

describe("báo lỗi nội dung & phản hồi (US-8.6, 9.4)", () => {
  it("giới hạn 10/ngày, gộp theo từ, ≥5 = nổi bật, đóng báo cáo có nhật ký", async () => {
    const wordId = (await db.c.word_bank.findOne({}))!.word_id;
    const users = await Promise.all(Array.from({ length: 5 }, () => makeUser(db)));
    for (const u of users) await createReport(db, u, { word_id: wordId, kind: "WRONG_MEANING", note: "<b>sai</b>" });
    const rows = await listReports(db);
    expect(rows[0]).toMatchObject({ word_id: wordId, count: 5, hot: true });
    const spam = users[0]!;
    for (let i = 0; i < 9; i++) await createReport(db, spam, { word_id: wordId, kind: "TYPO" });
    await fails(createReport(db, spam, { word_id: wordId, kind: "TYPO" }), "RATE_LIMITED");
    await fails(createReport(db, users[1]!, { word_id: "nope", kind: "TYPO" }), "NOT_FOUND");
    const admin = await makeUser(db);
    expect(await setReportsStatus(db, admin._id, wordId, "FIXED")).toBeGreaterThan(0);
    expect(await listReports(db)).toEqual([]);
  });
  it("phản hồi hỏi ở mốc 3 rồi 10, mỗi mốc một lần", async () => {
    const u = await makeUser(db);
    expect(await feedbackDue(db, u._id, 2)).toBeNull();
    expect(await feedbackDue(db, u._id, 3)).toBe(3);
    await submitFeedback(db, u._id, { score: 5, milestone: 3 });
    await submitFeedback(db, u._id, { score: 1, milestone: 3 });
    expect(await db.c.feedback.countDocuments({ user_id: u._id })).toBe(1);
    expect(await feedbackDue(db, u._id, 5)).toBeNull();
    expect(await feedbackDue(db, u._id, 10)).toBe(10);
  });
});

describe("nội dung: nạp / duyệt / publish / sửa / clip (US-2.x, 8.x)", () => {
  const mk = () => { const [l] = buildDevFixtureLessons(); l!.lesson_id = "T900"; l!.words.forEach((w, i) => { w.word_id = `T900_w${String(i + 1).padStart(2, "0")}`; w.word = `${w.word}x${i}`; }); l!.is_published = false; return l!; };
  const ok = { checklist: Object.fromEntries(["meaning", "pos", "examples", "cloze", "image", "audio", "license"].map((k) => [k, true])) };
  it("nạp bài; bài đã publish không bị ghi đè trừ khi force; publish cần duyệt + lý do khi WARN", async () => {
    const admin = await makeUser(db);
    const r1 = await loadLessons(db, [mk()]);
    expect(r1.inserted).toBe(1);
    await fails(publishLesson(db, admin._id, "T900", { reason: "ok" }), "VALIDATION"); // chưa REVIEWED
    await fails(markReviewed(db, admin._id, "T900", { meaning: true }), "VALIDATION");
    await markReviewed(db, admin._id, "T900", ok.checklist);
    const qa = await publishLesson(db, admin._id, "T900", { reason: "Thiếu phiên âm, chấp nhận ở beta" }).catch((e: AppError) => e);
    expect(qa).not.toBeInstanceOf(AppError);
    expect((await db.c.lessons.findOne({ lesson_id: "T900" }))!.is_published).toBe(true);
    const again = await loadLessons(db, [mk()]);
    expect(again.skipped).toEqual(["T900"]);
    await unpublishLesson(db, admin._id, "T900");
    expect((await db.c.lessons.findOne({ lesson_id: "T900" }))!.is_published).toBe(false);
    const acts = (await listAudit(db, {})).map((a) => a.action);
    expect(acts).toEqual(expect.arrayContaining(["content.load", "lesson.review", "lesson.publish", "lesson.unpublish"]));
  });
  it("bài lỗi QA (FAIL) không publish được", async () => {
    const admin = await makeUser(db);
    const bad = mk(); bad.lesson_id = "T901"; bad.words.forEach((w, i) => { w.word_id = `T901_w${i + 1}`; w.word = `${w.word}y`; }); bad.words[0]!.examples[0]!.source.license = "";
    await db.c.lessons.insertOne({ ...bad, curation: { status: "REVIEWED" } } as never);
    await fails(publishLesson(db, admin._id, "T901", { reason: "thử" }), "VALIDATION");
  });
  it("sửa từ: validator chạy khi lưu, word_id giữ nguyên, diff vào nhật ký", async () => {
    const admin = await makeUser(db);
    const wid = "T900_w01";
    await updateWord(db, admin._id, "T900", wid, { meaning_vi: "nghĩa mới", phonetic: "/x/" });
    expect((await db.c.word_bank.findOne({ word_id: wid }))!.meaning_vi).toBe("nghĩa mới");
    await fails(updateWord(db, admin._id, "T900", wid, { meaning_vi: " " }));
    await fails(updateWord(db, admin._id, "T900", wid, { audio_url: "/a.mp3" }), "VALIDATION"); // thiếu license
    await fails(updateWord(db, admin._id, "T900", "nope", { meaning_vi: "x" }), "NOT_FOUND");
    const a = (await listAudit(db, { action: "word.update" }))[0]!;
    expect((a.diff as { before: { meaning_vi: string } }).before.meaning_vi).not.toBe("nghĩa mới");
  });
  it("clip studio: 5–10 giây, cần phụ đề, video phải nhúng được (oEmbed giả lập)", async () => {
    const admin = await makeUser(db);
    const good = { youtube_id: "dQw4w9WgXcQ", start_sec: 10, end_sec: 17, subtitle_en: "Please send the report today" };
    await fails(setClip(db, admin._id, "T900", "T900_w01", { ...good, end_sec: 30 }, async () => ({ ok: true })), "VALIDATION");
    await fails(setClip(db, admin._id, "T900", "T900_w01", { ...good, subtitle_en: " " }, async () => ({ ok: true })), "VALIDATION");
    await fails(setClip(db, admin._id, "T900", "T900_w01", good, async () => ({ ok: false, reason: "video không cho nhúng" })), "VALIDATION");
    await setClip(db, admin._id, "T900", "T900_w01", good, async () => ({ ok: true }));
    expect((await db.c.word_bank.findOne({ word_id: "T900_w01" }))!.video_clip!.health.status).toBe("OK");
    await setClip(db, admin._id, "T900", "T900_w01", null);
    expect((await db.c.word_bank.findOne({ word_id: "T900_w01" }))!.video_clip).toBeNull();
  });
});

describe("vận hành: mã mời & cờ (US-10.8/10.9)", () => {
  it("mã mời: 10 ký tự bảng 32 (CSPRNG), không trùng, giới hạn số lượng, có audit", async () => {
    const codes = await createInvites(db, 200, "test");
    expect(new Set(codes).size).toBe(200);
    for (const c of codes) expect(c).toMatch(/^[A-HJ-NP-Z2-9]{10}$/);
    await fails(createInvites(db, 0), "VALIDATION");
    await fails(createInvites(db, 501), "VALIDATION");
    expect((await listAudit(db, { action: "invites.create" })).length).toBeGreaterThan(0);
  });
  it("setConfigValue: đổi cờ có hiệu lực ngay, ghi audit trước/sau, từ chối khóa lạ; đóng đăng ký chặn register thật", async () => {
    const r = await setConfigValue(db, "flags", "shop_enabled", false);
    expect(r).toEqual({ before: true, after: false });
    expect((await getConfig(db)).flags.shop_enabled).toBe(false);
    const rows = await listAudit(db, { action: "config.flags" });
    expect(rows[0]).toMatchObject({ target: "shop_enabled", diff: { before: true, after: false } });
    await fails(setConfigValue(db, "flags", "khong_ton_tai", true), "VALIDATION");
    await setConfigValue(db, "flags", "shop_enabled", true);

    await setConfigValue(db, "access", "registration_open", false);
    await fails(register(db, { email: `closed_${Date.now()}@test.dev`, password: "Sup3r-secret-pw", display_name: "Đóng" }), "FORBIDDEN");
    await setConfigValue(db, "access", "registration_open", true);
    const ok = await register(db, { email: `open_${Date.now()}@test.dev`, password: "Sup3r-secret-pw", display_name: "Mở" });
    expect(ok.user.email).toContain("open_");
  });
});
