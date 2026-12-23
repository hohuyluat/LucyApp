import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildStagePlan, chestReward, levelFromXp, levelUpRewards } from "@lucy/game-engine";
import { DEFAULT_CONFIG } from "@lucy/schemas";
import { withTransaction, type Database } from "@/server/db";
import { claimChest, startLesson, submitStage, type StartResult } from "@/server/lessons";
import { equipItem } from "@/server/inventory";
import { listShop, purchase } from "@/server/shop";
import { getConfig } from "@/server/config";
import { awardProgress } from "@/server/progress";
import { buildHome } from "@/server/profile";
import { completeOnboarding } from "@/server/users";
import { reconcileWallets } from "@/server/wallet";
import { dropTestDb, makeTestDb, makeUser } from "./helpers";

let db: Database;
beforeAll(async () => { db = await makeTestDb({ lessons: true }); });
afterAll(async () => { await dropTestDb(db); });

/** Mô phỏng client: dùng chung engine để dựng đề từ seed rồi trả lời. */
function answersFor(start: StartResult, stageIdx: number, wrong = 0) {
  const plan = buildStagePlan({
    lesson: { lesson_id: start.lesson.lesson_id, words: start.lesson.words },
    reviewWords: start.review_words,
    bank: new Map(start.bank.map((b) => [b.word_id, b])),
    seed: start.seed, stageIdx, reviewCapSession: 5,
  });
  return plan.map((q, i) => ({ qid: q.qid, value: i < wrong ? "SAI" : q.answer, ms: 800 }));
}

async function playLesson(userId: any, now = new Date(), wrongPerStage = 0) {
  const start = await startLesson(db, userId, { now });
  const results = [];
  for (let i = 0; i < 3; i++) {
    results.push(await submitStage(db, userId, { session_id: start.session_id, stage_idx: i, attempt_id: `a${i}`, answers: answersFor(start, i, wrongPerStage) }, now));
  }
  return { start, results };
}

describe("V0: một vòng chơi trọn vẹn", () => {
  it("start → 3 chặng → rương: XP/Xu/level đúng, sổ cái khớp", async () => {
    const u = await makeUser(db);
    const { start, results } = await playLesson(u._id);
    expect(start.lesson.words).toHaveLength(15);
    // mỗi chặng 6 câu đúng (5 từ + Nối cặp): XP = 10*6 + combo(2+4+6+8) + 20 + hoàn hảo 10 = 110; Xu 15 + 5
    expect(results.map((r) => r.xp_gained)).toEqual([110, 110, 110]);
    expect(results.map((r) => r.coins_gained)).toEqual([20, 20, 20]);
    expect(results[2]).toMatchObject({ lesson_completed: true, stars: 3, accuracy: 1 });
    // mục tiêu ngày 150 XP: vượt mốc ở chặng 2 (220 XP) → thưởng đúng một lần
    expect(results.map((r) => r.goal_reached)).toEqual([false, true, false]);
    expect(results[1]!.goal_coins).toBe(DEFAULT_CONFIG.economy.daily_goal_coins);

    const chest = await claimChest(db, u._id, start.session_id);
    const tier = DEFAULT_CONFIG.economy.chest_tiers.find((t) => t.id === chest.chest.id)!;
    expect(tier).toBeTruthy();
    const reward = chestReward(1, DEFAULT_CONFIG.economy, tier.mult);
    expect(chest).toMatchObject({ xp_gained: reward.xp, coins_gained: reward.coinsRaw });

    const after = (await db.c.users.findOne({ _id: u._id }))!;
    const expectedXp = 110 * 3 + reward.xp;
    expect(after.total_xp).toBe(expectedXp);
    expect(after.level).toBe(levelFromXp(expectedXp, DEFAULT_CONFIG.levels));
    expect(after.stats.lessons_completed).toBe(1);
    expect(after.streak.current).toBe(1);
    expect(after.daily.xp_earned).toBe(expectedXp);
    // Xu = 3×20 + rương + quà mục tiêu ngày + quà lên level
    const gifts = levelUpRewards(1, after.level, DEFAULT_CONFIG.level_rewards).reduce((x, g) => x + g.coins, 0);
    expect(after.wallet.coins).toBe(60 + reward.coinsRaw + DEFAULT_CONFIG.economy.daily_goal_coins + gifts);
    expect(await reconcileWallets(db)).toEqual([]);
  });

  it("claim-chest bị từ chối khi chưa đủ 3 chặng; gọi lại trả kết quả cũ, không cộng đôi", async () => {
    const u = await makeUser(db);
    const start = await startLesson(db, u._id);
    await submitStage(db, u._id, { session_id: start.session_id, stage_idx: 0, attempt_id: "a", answers: answersFor(start, 0) });
    await expect(claimChest(db, u._id, start.session_id)).rejects.toMatchObject({ code: "CONFLICT" });
    for (const i of [1, 2]) await submitStage(db, u._id, { session_id: start.session_id, stage_idx: i, attempt_id: "a", answers: answersFor(start, i) });
    const a = await claimChest(db, u._id, start.session_id);
    const b = await claimChest(db, u._id, start.session_id);
    expect(b.replayed).toBe(true);
    expect(b.xp_gained).toBe(a.xp_gained);
    expect(await db.c.wallet_transactions.countDocuments({ idempotency_key: `CHEST:${u._id}:${start.session_id}` })).toBe(1);
  });

  it("bấm Chơi khi còn phiên → tiếp tục phiên cũ; phiên > 24h bị bỏ", async () => {
    const u = await makeUser(db);
    const a = await startLesson(db, u._id);
    const b = await startLesson(db, u._id);
    expect(b).toMatchObject({ resumed: true, session_id: a.session_id, seed: a.seed });
    const later = new Date(Date.now() + 25 * 3600 * 1000);
    const c = await startLesson(db, u._id, { now: later });
    expect(c.session_id).not.toBe(a.session_id);
    expect((await db.c.lesson_sessions.findOne({ _id: new (await import("mongodb")).ObjectId(a.session_id) }))!.status).toBe("ABANDONED");
  });

  it("chặng phải nộp theo thứ tự; nộp lại chặng đã xong trả kết quả cũ", async () => {
    const u = await makeUser(db);
    const s = await startLesson(db, u._id);
    await expect(submitStage(db, u._id, { session_id: s.session_id, stage_idx: 1, attempt_id: "a", answers: [] })).rejects.toMatchObject({ code: "VALIDATION" });
    const first = await submitStage(db, u._id, { session_id: s.session_id, stage_idx: 0, attempt_id: "a", answers: answersFor(s, 0) });
    const again = await submitStage(db, u._id, { session_id: s.session_id, stage_idx: 0, attempt_id: "b", answers: answersFor(s, 0) });
    expect(again.replayed).toBe(true);
    expect(again.xp_gained).toBe(first.xp_gained);
    expect((await db.c.users.findOne({ _id: u._id }))!.total_xp).toBe(first.xp_gained);
  });

  it("người khác không nộp được phiên của bạn", async () => {
    const a = await makeUser(db), b = await makeUser(db);
    const s = await startLesson(db, a._id);
    await expect(submitStage(db, b._id, { session_id: s.session_id, stage_idx: 0, attempt_id: "x", answers: answersFor(s, 0) })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("chống gian lận", () => {
  it("server chấm lại: cờ correct/đáp án sai/qid lạ không tạo thêm điểm", async () => {
    const u = await makeUser(db);
    const s = await startLesson(db, u._id);
    const forged = [...answersFor(s, 0, 6), { qid: "0:FAKE:MEANING", value: "x" }, { qid: "0:FAKE2:MEANING", value: "y" }];
    const r = await submitStage(db, u._id, { session_id: s.session_id, stage_idx: 0, attempt_id: "a", answers: forged });
    expect(r.correct).toBe(0);
    expect(r.xp_gained).toBe(20); // chỉ thưởng hoàn thành chặng
  });
  it("200 request nộp lặp tuần tự không tạo thêm Xu/XP", async () => {
    const u = await makeUser(db);
    const s = await startLesson(db, u._id);
    const body = { session_id: s.session_id, stage_idx: 0, attempt_id: "a", answers: answersFor(s, 0) };
    const first = await submitStage(db, u._id, body);
    for (let i = 0; i < 200; i++) await submitStage(db, u._id, body);
    const after = (await db.c.users.findOne({ _id: u._id }))!;
    expect(after.total_xp).toBe(first.xp_gained + 0);
    expect(await db.c.wallet_transactions.countDocuments({ user_id: u._id, type: "EARN_STAGE" })).toBe(1);
  });
  it("20 request song song cùng chặng → ghi đúng một lần", async () => {
    const u = await makeUser(db);
    const s = await startLesson(db, u._id);
    const body = { session_id: s.session_id, stage_idx: 0, attempt_id: "a", answers: answersFor(s, 0) };
    const rs = await Promise.all(Array.from({ length: 20 }, () => submitStage(db, u._id, body)));
    expect(rs.filter((r) => !r.replayed)).toHaveLength(1);
    const after = (await db.c.users.findOne({ _id: u._id }))!;
    expect(after.total_xp).toBe(rs[0]!.xp_gained);
    expect(after.wallet.coins).toBe(20 + 20); // thưởng chặng + quà lên Lv2 (110 XP ≥ 100)
    expect(await db.c.wallet_transactions.countDocuments({ user_id: u._id, type: "EARN_STAGE" })).toBe(1);
    expect(await db.c.wallet_transactions.countDocuments({ user_id: u._id, type: "EARN_LEVELUP" })).toBe(1);
    expect((await db.c.lesson_sessions.findOne({ user_id: u._id }))!.stages).toHaveLength(1);
    expect(await reconcileWallets(db)).toEqual([]);
  });
});

describe("trần Xu/ngày và level", () => {
  it("vượt trần ngày: Xu bị cắt, XP không bị cắt; quà level không tính vào trần", async () => {
    const u = await makeUser(db);
    await db.c.users.updateOne({ _id: u._id }, { $set: { "daily.coins_earned": 190 } });
    const s = await startLesson(db, u._id);
    const r = await submitStage(db, u._id, { session_id: s.session_id, stage_idx: 0, attempt_id: "a", answers: answersFor(s, 0) });
    expect(r).toMatchObject({ xp_gained: 110, coins_gained: 10, coins_capped: 10 });
    const after = (await db.c.users.findOne({ _id: u._id }))!;
    expect(after.daily.coins_earned).toBe(200);
    // chặng 1 (110 XP) đã lên Lv2 → quà 20 Xu ngoài trần; chặng 2 → 220 XP (chưa tới Lv3 = 300) nhưng vượt mục tiêu ngày (+20), cũng ngoài trần
    expect(r.gifts[0]).toMatchObject({ level: 2, coins: 20 });
    const r2 = await submitStage(db, u._id, { session_id: s.session_id, stage_idx: 1, attempt_id: "a", answers: answersFor(s, 1) });
    expect(r2).toMatchObject({ coins_gained: 0, coins_capped: 20, level_after: 2, goal_reached: true, gifts: [] });
    expect((await db.c.users.findOne({ _id: u._id }))!.wallet.coins).toBe(10 + 20 + DEFAULT_CONFIG.economy.daily_goal_coins);
    expect((await db.c.users.findOne({ _id: u._id }))!.daily.coins_earned).toBe(200);
  });
  it("sang ngày mới: bộ đếm trần được đặt lại", async () => {
    const u = await makeUser(db);
    await db.c.users.updateOne({ _id: u._id }, { $set: { "daily.coins_earned": 200, "daily.date": "2020-01-01" } });
    const s = await startLesson(db, u._id);
    const r = await submitStage(db, u._id, { session_id: s.session_id, stage_idx: 0, attempt_id: "a", answers: answersFor(s, 0) });
    expect(r.coins_gained).toBe(20);
  });
  it("mục tiêu ngày: chỉ thưởng một lần/ngày dù cộng thêm nhiều lần; ngày mới đếm lại từ 0", async () => {
    const u = await makeUser(db);
    const cfg = await getConfig(db);
    let n = 0;
    const award = (xp: number, today: string) => withTransaction(db, async (s) => {
      const user = (await db.c.users.findOne({ _id: u._id }, { session: s }))!;
      return awardProgress(db, s, user, cfg, { xp, coinsRaw: 0, coinType: "EARN_STAGE", coinKey: `k${++n}`, today, ref: {} });
    });
    expect(await award(100, "2026-12-10")).toMatchObject({ goal_reached: false, goal_coins: 0, xp_today: 100, goal_xp: 150 });
    expect(await award(60, "2026-12-10")).toMatchObject({ goal_reached: true, goal_coins: 20, xp_today: 160 });
    expect(await award(500, "2026-12-10")).toMatchObject({ goal_reached: false, goal_coins: 0, xp_today: 660 });
    expect(await db.c.wallet_transactions.countDocuments({ user_id: u._id, type: "EARN_DAILY_GOAL" })).toBe(1);
    expect(await award(200, "2026-12-11")).toMatchObject({ goal_reached: true, xp_today: 200 });
    expect(await db.c.wallet_transactions.countDocuments({ user_id: u._id, type: "EARN_DAILY_GOAL" })).toBe(2);
    expect(await reconcileWallets(db)).toEqual([]);
  });
  it("/api/home: tuần có hôm nay đã học, mục tiêu ngày đạt, vùng có tiến độ; người mới chưa có gì", async () => {
    const fresh = await makeUser(db);
    const h0 = await buildHome(db, fresh._id);
    expect(h0.week).toHaveLength(7);
    expect(h0.week.filter((d) => d.done)).toHaveLength(0);
    expect(h0.week[6]).toMatchObject({ today: true, done: false });
    expect(h0.goal).toMatchObject({ xp: 0, target: 150, done: false });
    expect(h0.zones.every((z) => (z.played ?? 0) === 0)).toBe(true);

    const u = await makeUser(db);
    const { start } = await playLesson(u._id);
    await claimChest(db, u._id, start.session_id);
    const h = await buildHome(db, u._id);
    expect(h.week[6]).toMatchObject({ today: true, done: true });
    expect(h.goal.done).toBe(true);
    expect(h.zones.find((z) => z.zone_id === start.lesson.zone)!.played).toBe(1);
    expect(h.me.daily.xp_earned).toBeGreaterThanOrEqual(330);
  });
  it("rương: loại rương do server quyết định, ổn định theo phiên (mở lại không đổi)", async () => {
    const seen = new Set<string>();
    for (let i = 0; i < 12; i++) {
      const u = await makeUser(db);
      const { start } = await playLesson(u._id);
      const a = await claimChest(db, u._id, start.session_id);
      const b = await claimChest(db, u._id, start.session_id);
      expect(b.chest).toEqual(a.chest);
      expect(b.replayed).toBe(true);
      seen.add(a.chest.id);
      expect(DEFAULT_CONFIG.economy.chest_tiers.map((t) => t.id)).toContain(a.chest.id);
    }
    expect(seen.size).toBeGreaterThanOrEqual(2);
  });
  it("nhảy nhiều level một lần: thưởng đủ từng level, vật phẩm đúng một lần", async () => {
    const u = await makeUser(db, { total_xp: 950 }); // Lv4 (ngưỡng Lv5 = 1000); +110 XP → 1060
    await db.c.users.updateOne({ _id: u._id }, { $set: { level: 4 } });
    const s = await startLesson(db, u._id);
    const r = await submitStage(db, u._id, { session_id: s.session_id, stage_idx: 0, attempt_id: "a", answers: answersFor(s, 0) });
    expect(r).toMatchObject({ level_before: 4, level_after: 5 });
    expect(r.gifts).toHaveLength(1);
    expect(r.gifts[0]).toMatchObject({ level: 5, coins: 50, items: [{ sku: "FRAME_BRONZE", granted: 1 }] });
    expect(await db.c.user_inventory.countDocuments({ user_id: u._id, sku: "FRAME_BRONZE" })).toBe(1);
  });
  it("một lần cộng XP vượt nhiều level: thưởng đủ mọi level đã qua, mỗi level đúng một lần", async () => {
    const u = await makeUser(db);
    const cfg = await getConfig(db);
    const run = (xp = 1000) => withTransaction(db, async (s) => {
      const user = (await db.c.users.findOne({ _id: u._id }, { session: s }))!;
      return awardProgress(db, s, user, cfg, { xp, coinsRaw: 0, coinType: "EARN_STAGE", coinKey: "unused", today: "2026-12-04", ref: {} });
    });
    const r = await run();
    expect(r).toMatchObject({ level_before: 1, level_after: 5 });
    expect(r.gifts.map((g) => g.level)).toEqual([2, 3, 4, 5]);
    expect(r.gifts.map((g) => g.coins)).toEqual([20, 30, 40, 50]);
    expect(r.gifts[3]!.items).toMatchObject([{ sku: "FRAME_BRONZE", granted: 1 }]);
    // chạy lại với level đã tăng: không có quà mới
    const r2 = await run(0);
    expect(r2.gifts).toEqual([]);
    expect(await db.c.wallet_transactions.countDocuments({ user_id: u._id, type: "EARN_LEVELUP" })).toBe(4);
  });
  it("đạt MAX: level giữ nguyên, XP vẫn tăng, không có quà thêm", async () => {
    const u = await makeUser(db, { total_xp: 60000, level: 30 });
    const s = await startLesson(db, u._id);
    const r = await submitStage(db, u._id, { session_id: s.session_id, stage_idx: 0, attempt_id: "a", answers: answersFor(s, 0) });
    expect(r).toMatchObject({ level_before: 30, level_after: 30, gifts: [] });
    const after = (await db.c.users.findOne({ _id: u._id }))!;
    expect(after.level).toBe(30);
    expect(after.total_xp).toBe(60000 + 110);
    expect(after.wallet.coins).toBe(20);
  });
});

describe("streak, SRS và chọn bài", () => {
  it("hoàn thành bài cập nhật streak; mốc 7 ngày cấp Xu đúng một lần", async () => {
    const u = await makeUser(db);
    await db.c.users.updateOne({ _id: u._id }, { $set: { streak: { current: 6, longest: 6, last_completed_date: "2026-12-03", freeze_shields: 0 } } });
    const now = new Date("2026-12-04T05:00:00Z"); // 12:00 ngày 04 giờ VN
    const { results } = await playLesson(u._id, now);
    expect(results[2]!.streak).toMatchObject({ current: 7, milestones: [{ milestone: 7, coins: 50 }] });
    expect(await db.c.wallet_transactions.countDocuments({ idempotency_key: `STREAK:${u._id}:7` })).toBe(1);
  });
  it("từ của chặng vào SRS (level 0, ôn ngày mai); từ sai tăng wrong_count", async () => {
    const u = await makeUser(db);
    const now = new Date("2026-12-04T05:00:00Z");
    const s = await startLesson(db, u._id, { now });
    await submitStage(db, u._id, { session_id: s.session_id, stage_idx: 0, attempt_id: "a", answers: answersFor(s, 0, 2) }, now);
    const docs = await db.c.user_word_progress.find({ user_id: u._id }).toArray();
    expect(docs).toHaveLength(5);
    expect(docs.every((d) => d.level === 0 && d.next_review_at === "2026-12-05")).toBe(true);
    expect(docs.filter((d) => d.wrong_count === 1)).toHaveLength(2);
  });
  it("từ đến hạn được trộn vào bài kế tiếp (≤ 5, chốt vào session)", async () => {
    const u = await makeUser(db);
    const day1 = new Date("2026-12-04T05:00:00Z");
    const s1 = await playLesson(u._id, day1);
    await claimChest(db, u._id, s1.start.session_id, day1);
    const day2 = new Date("2026-12-05T05:00:00Z");
    // ép chọn bài còn lại để từ ôn không trùng từ bài này
    const s2 = await startLesson(db, u._id, { now: day2 });
    expect(s2.lesson.lesson_id).not.toBe(s1.start.lesson.lesson_id); // loại bài vừa chơi (kho 2 bài)
    expect(s2.review_words.length).toBe(5);
    const sess = await db.c.lesson_sessions.findOne({ _id: new (await import("mongodb")).ObjectId(s2.session_id) });
    expect(sess!.review_word_ids).toHaveLength(5);
  });
  it("chọn bài: vùng khóa theo level bị từ chối; không bao giờ trả 'hết bài'", async () => {
    const u = await makeUser(db);
    await expect(startLesson(db, u._id, { zone: "INTERVIEW" })).rejects.toMatchObject({ code: "LEVEL_TOO_LOW" });
    await expect(startLesson(db, u._id, { zone: "NOPE" })).rejects.toMatchObject({ code: "VALIDATION" });
    for (let i = 0; i < 6; i++) {
      const s = await startLesson(db, u._id, { zone: "OFFICE" });
      expect(s.lesson.zone).toBe("OFFICE");
      await db.c.lesson_sessions.updateOne({ _id: new (await import("mongodb")).ObjectId(s.session_id) }, { $set: { status: "CHEST_CLAIMED" } });
    }
  });
});

describe("onboarding, cửa hàng, kho đồ, trang bị", () => {
  it("quà tân thủ: +Xu, vật phẩm khởi đầu tự trang bị, idempotent", async () => {
    const u = await makeUser(db);
    await completeOnboarding(db, u._id);
    await completeOnboarding(db, u._id);
    const after = (await db.c.users.findOne({ _id: u._id }))!;
    expect(after.wallet.coins).toBe(50);
    expect(await db.c.user_inventory.find({ user_id: u._id }).toArray()).toMatchObject([{ sku: "HAT_WOOL", is_equipped: true, quantity: 1 }]);
    expect(after.onboarding.completed_at).not.toBeNull();
  });

  it("mua: trừ Xu + vào kho; lỗi đúng mã; idempotent; không âm", async () => {
    const u = await makeUser(db, { coins: 200, level: 1 });
    await expect(purchase(db, u._id, { sku: "PET_CAT", idempotency_key: "key-12345" })).rejects.toMatchObject({ code: "LEVEL_TOO_LOW" });
    await expect(purchase(db, u._id, { sku: "HAT_PILOT", idempotency_key: "key-00001" })).rejects.toMatchObject({ code: "LEVEL_TOO_LOW" });
    await expect(purchase(db, u._id, { sku: "FRAME_LEAF", qty: 2, idempotency_key: "key-00002" })).rejects.toMatchObject({ code: "VALIDATION" });
    const ok = await purchase(db, u._id, { sku: "HAT_BOW", idempotency_key: "key-buy-bow" });
    expect(ok).toMatchObject({ spent: 60, balance_after: 140, replayed: false });
    const replay = await purchase(db, u._id, { sku: "HAT_BOW", idempotency_key: "key-buy-bow" });
    expect(replay).toMatchObject({ replayed: true, balance_after: 140 });
    expect((await db.c.users.findOne({ _id: u._id }))!.wallet.coins).toBe(140);
    await expect(purchase(db, u._id, { sku: "HAT_BOW", idempotency_key: "key-other-1" })).rejects.toMatchObject({ code: "ALREADY_OWNED" });
    await db.c.users.updateOne({ _id: u._id }, { $set: { level: 12 } });
    await expect(purchase(db, u._id, { sku: "CAPE_WIZARD", idempotency_key: "key-other-2" })).rejects.toMatchObject({ code: "INSUFFICIENT_FUNDS" });
    expect((await db.c.users.findOne({ _id: u._id }))!.wallet.coins).toBe(140);
    expect(await reconcileWallets(db)).toEqual([]);
  });

  it("2 request mua song song cùng món → sở hữu 1 lần, trừ Xu 1 lần", async () => {
    const u = await makeUser(db, { coins: 1000, level: 5 });
    const rs = await Promise.allSettled(Array.from({ length: 10 }, (_, i) => purchase(db, u._id, { sku: "SUIT_OFFICE", idempotency_key: `par-key-${i}` })));
    expect(rs.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect((await db.c.users.findOne({ _id: u._id }))!.wallet.coins).toBe(600);
    expect((await db.c.user_inventory.findOne({ user_id: u._id, sku: "SUIT_OFFICE" }))!.quantity).toBe(1);
  });

  it("20 lần mua song song cùng idempotency_key → trừ Xu đúng một lần", async () => {
    const u = await makeUser(db, { coins: 1000, level: 5 });
    await Promise.all(Array.from({ length: 20 }, () => purchase(db, u._id, { sku: "SCARF_RED", idempotency_key: "same-key-xyz" })));
    expect((await db.c.users.findOne({ _id: u._id }))!.wallet.coins).toBe(820);
  });

  it("nhiều lần mua song song không bao giờ làm số dư âm", async () => {
    const u = await makeUser(db, { coins: 250, level: 5 });
    const skus = ["HAT_BOW", "HAT_PARTY", "SCARF_RED", "FRAME_LEAF", "FRAME_BRONZE", "PET_FISH"]; // 60+120+180+100+150+300
    const rs = await Promise.allSettled(skus.map((sku, i) => purchase(db, u._id, { sku, idempotency_key: `neg-key-${i}` })));
    const after = (await db.c.users.findOne({ _id: u._id }))!;
    expect(after.wallet.coins).toBeGreaterThanOrEqual(0);
    const spent = (await db.c.user_inventory.find({ user_id: u._id }).toArray()).length;
    expect(rs.filter((r) => r.status === "fulfilled")).toHaveLength(spent);
    expect(await reconcileWallets(db)).toEqual([]);
  });

  it("cửa hàng: trạng thái BUYABLE / NEED_COINS / LOCKED_BY_LEVEL / OWNED", async () => {
    const u = await makeUser(db, { coins: 200, level: 2 });
    await purchase(db, u._id, { sku: "HAT_BOW", idempotency_key: "shop-key-1" });
    const shop = await listShop(db, u._id);
    const by = Object.fromEntries(shop.items.map((i) => [i.sku, i]));
    expect(by.HAT_BOW!.status).toBe("OWNED");
    expect(by.PET_FISH).toMatchObject({ status: "NEED_COINS", missing_coins: 160 });
    expect(by.PET_CAT!.status).toBe("LOCKED_BY_LEVEL");
    expect(by.FRAME_LEAF!.status).toBe("BUYABLE");
    expect(shop.items.some((i) => i.sku === "SHIELD_STREAK")).toBe(true);
  });

  it("cờ shop_enabled=false → FEATURE_DISABLED", async () => {
    const u = await makeUser(db);
    await db.c.app_config.updateOne({ _id: "flags" as never }, { $set: { "values.shop_enabled": false } });
    const { invalidateConfig } = await import("@/server/config");
    invalidateConfig(db);
    await expect(purchase(db, u._id, { sku: "HAT_BOW", idempotency_key: "flag-key-1" })).rejects.toMatchObject({ code: "FEATURE_DISABLED" });
    await db.c.app_config.updateOne({ _id: "flags" as never }, { $set: { "values.shop_enabled": true } });
    invalidateConfig(db);
  });

  it("kho đồ: mua → trang bị → thay món cùng slot", async () => {
    const u = await makeUser(db, { coins: 1000, level: 5 });
    await purchase(db, u._id, { sku: "HAT_BOW", idempotency_key: "eq-key-1" });
    await purchase(db, u._id, { sku: "SUIT_OFFICE", idempotency_key: "eq-key-2" });
    await withTransaction(db, (s) => equipItem(db, s, u._id, "HAT_BOW"));
    await withTransaction(db, (s) => equipItem(db, s, u._id, "SUIT_OFFICE"));
    const eq = await db.c.user_inventory.find({ user_id: u._id, is_equipped: true }).toArray();
    expect(eq.map((x) => x.sku)).toEqual(["SUIT_OFFICE"]);
  });
});

describe("đối soát cuối", () => {
  it("sau toàn bộ kịch bản, ví khớp sổ cái cho mọi user", async () => {
    expect(await reconcileWallets(db)).toEqual([]);
  });
});
