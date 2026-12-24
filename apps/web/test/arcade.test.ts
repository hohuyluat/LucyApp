import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "@lucy/schemas";
import { arcadeInfo, finishArcade, startArcade, type ArcadeStart } from "@/server/arcade";
import { exportData } from "@/server/account";
import { invalidateConfig, seedConfig } from "@/server/config";
import { reconcileWallets } from "@/server/wallet";
import type { Database } from "@/server/db";
import { dropTestDb, makeTestDb, makeUser } from "./helpers";

let db: Database;
beforeAll(async () => { db = await makeTestDb({ lessons: true }); });
afterAll(async () => { await dropTestDb(db); });

const answers = (s: ArcadeStart, right = s.rounds.length) => s.rounds.map((r, i) => ({ rid: r.rid, value: i < right ? r.answer : "" }));
const userOf = async (id: Parameters<typeof finishArcade>[1]) => (await db.c.users.findOne({ _id: id }))!;

describe("game giải trí (US-4.10)", () => {
  it("server chấm lại theo seed, trả XP/Xu qua ví và dừng khi hết mạng", async () => {
    const u = await makeUser(db);
    const s = await startArcade(db, u._id, "MONSTER");
    expect(s.rounds).toHaveLength(DEFAULT_CONFIG.arcade.rounds);
    expect(s.lives).toBe(3);
    // đúng 6 (chuỗi 4 được khiên), rồi sai 3 câu: khiên đỡ lần sai đầu, 2 lần sau trừ 2 mạng; câu cuối đúng vẫn được chấm
    const sent = s.rounds.map((r, i) => ({ rid: r.rid, value: i >= 6 && i < 9 ? "" : r.answer }));
    const res = await finishArcade(db, u._id, { run_id: s.run_id, answers: sent });
    expect(res).toMatchObject({ correct: 7, played: 10, best_combo: 6, rewarded: true, coins_gained: 14, xp_gained: 42 });
    expect(res.missed.length).toBeGreaterThan(0);
    expect((await userOf(u._id)).wallet.coins).toBe(14);
    expect(res.score).toBeGreaterThan(600);
    expect((await arcadeInfo(db, u._id)).best.MONSTER).toBe(res.score);
    expect((await exportData(db, u._id)).arcade_runs).toHaveLength(1);
    expect(await reconcileWallets(db)).toEqual([]);
  });

  it("nộp song song cùng một lượt chỉ trả thưởng một lần", async () => {
    const u = await makeUser(db);
    const s = await startArcade(db, u._id, "RUNNER");
    const all = await Promise.all(Array.from({ length: 5 }, () => finishArcade(db, u._id, { run_id: s.run_id, answers: answers(s) })));
    expect(new Set(all.map((r) => r.coins_gained))).toEqual(new Set([20]));
    expect(all.filter((r) => !r.replayed)).toHaveLength(1);
    expect(await db.c.wallet_transactions.countDocuments({ user_id: u._id, type: "EARN_ARCADE" })).toBe(1);
    expect(await reconcileWallets(db)).toEqual([]);
  });

  it("chỉ N lượt đầu mỗi ngày có thưởng, kể cả khi nộp song song", async () => {
    const u = await makeUser(db);
    const runs = [];
    for (let i = 0; i < 7; i++) runs.push(await startArcade(db, u._id, "MONSTER"));
    const all = await Promise.all(runs.map((s) => finishArcade(db, u._id, { run_id: s.run_id, answers: answers(s, 2) })));
    expect(all.filter((r) => r.rewarded)).toHaveLength(DEFAULT_CONFIG.arcade.rewarded_runs_per_day);
    expect(await db.c.wallet_transactions.countDocuments({ user_id: u._id, type: "EARN_ARCADE" })).toBe(5);
    expect((await arcadeInfo(db, u._id)).rewarded_left).toBe(0);
    expect(await reconcileWallets(db)).toEqual([]);
  });

  it("mỗi người một bộ đề: không lặp từ của 2 lượt trước, có chen từ hay sai", async () => {
    const a = await makeUser(db), b = await makeUser(db);
    const asked = (s: ArcadeStart) => s.rounds.map((r) => r.word_id);
    const at = (min: number) => new Date(Date.now() + min * 60_000);
    const runs = [];
    for (let i = 0; i < 3; i++) runs.push(asked(await startArcade(db, a._id, "MONSTER", { seed: 100 + i, now: at(i) })));
    expect(new Set(runs.flat()).size).toBe(30); // 3 lượt × 10 câu, không trùng từ nào
    expect(asked(await startArcade(db, b._id, "MONSTER", { seed: 999 })).sort()).not.toEqual([...runs[0]!].sort());

    const c = await makeUser(db);
    const weak = ["DEV001_w03", "DEV002_w07"];
    await db.c.user_word_progress.insertMany(weak.map((word_id) => ({ user_id: c._id, word_id, wrong_count: 3 }) as never));
    for (const seed of [1, 2, 3, 4, 5]) {
      await db.c.arcade_runs.deleteMany({ user_id: c._id });
      expect(asked(await startArcade(db, c._id, "RUNNER", { seed }))).toEqual(expect.arrayContaining(weak));
    }
  });

  it("hai game mới: đúng số đáp án, server chấm và lưu kỷ lục riêng", async () => {
    for (const [game, n] of [["DELIVERY", 4], ["BEANSTALK", 3]] as const) {
      const u = await makeUser(db), s = await startArcade(db, u._id, game);
      expect(s.rounds.every((r) => r.options.length === n && r.options.includes(r.answer))).toBe(true);
      const res = await finishArcade(db, u._id, { run_id: s.run_id, answers: s.rounds.slice(0, 4).map((r, i) => ({ rid: r.rid, value: i < 1 ? r.answer : r.options.find((o) => o !== r.answer)!, ms: 9_000 })) });
      expect(res).toMatchObject({ game, correct: 1, played: 4, rewarded: true });
      expect((await arcadeInfo(db, u._id)).best).toMatchObject({ [game]: res.score, MONSTER: 0 });
    }
  });
  it("không nộp được lượt của người khác; cờ tắt thì không chơi được", async () => {
    const a = await makeUser(db), b = await makeUser(db);
    const s = await startArcade(db, a._id, "MONSTER");
    await expect(finishArcade(db, b._id, { run_id: s.run_id, answers: answers(s) })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(finishArcade(db, a._id, { run_id: "khong-hop-le", answers: [] })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await seedConfig(db, { ...DEFAULT_CONFIG, flags: { ...DEFAULT_CONFIG.flags, arcade_enabled: false } });
    await expect(startArcade(db, a._id, "MONSTER")).rejects.toMatchObject({ code: "FEATURE_DISABLED" });
    await seedConfig(db);
    invalidateConfig(db);
  });
});

describe("game giải trí: đa dạng câu hỏi", () => {
  it("trải đều qua các bài, không lặp từ của lượt gần nhất khi kho còn đủ", async () => {
    const d = await makeTestDb({ lessons: true });
    try {
      const u = await makeUser(d);
      const first = await startArcade(d, u._id, "MONSTER", { seed: 1 });
      const lessonOf = new Map((await d.c.lessons.find({ is_published: true }).toArray()).flatMap((l) => l.words.map((w) => [w.word_id, l.lesson_id] as const)));
      expect(new Set(first.rounds.map((r) => lessonOf.get(r.word_id))).size).toBeGreaterThan(1);
      const second = await startArcade(d, u._id, "MONSTER", { seed: 2 });
      const used = new Set(first.rounds.map((r) => r.word_id));
      expect(second.rounds.filter((r) => used.has(r.word_id))).toHaveLength(0);
    } finally {
      await dropTestDb(d);
    }
  });

  it("chọn gói, chủ đề, thưởng tốc độ và đặt ngôi sao hy vọng hoạt động qua finishArcade", async () => {
    const u = await makeUser(db);
    const info = await arcadeInfo(db, u._id);
    expect(info.packs.MIX).toBeGreaterThanOrEqual(30);
    expect(info.topics.some((t) => t.id === "ALL")).toBe(true);

    const fastRun = await startArcade(db, u._id, "MONSTER", { difficulty: "MIX", zone: "ALL", seed: 42 });
    const fastRes = await finishArcade(db, u._id, {
      run_id: fastRun.run_id,
      answers: fastRun.rounds.map((r, i) => ({ rid: r.rid, value: r.answer, ms: 1_000, hope: i === 0 })),
    });
    const baseRun = await startArcade(db, u._id, "MONSTER", { difficulty: "MIX", zone: "ALL", seed: 42 });
    const slowRes = await finishArcade(db, u._id, {
      run_id: baseRun.run_id,
      answers: baseRun.rounds.map((r) => ({ rid: r.rid, value: r.answer, ms: 60_000 })),
    });
    // câu 0 được đặt ngôi sao hy vọng ×2 (thêm 100 điểm) + 10 câu trả lời nhanh (+50 × 10)
    expect(fastRes.score - slowRes.score).toBe(100 + 50 * 10);
  });
});
