import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ObjectId } from "mongodb";
import { DEFAULT_CONFIG } from "@lucy/schemas";
import { addDays, enrollNewWord, localDate } from "@lucy/game-engine";
import { exportData } from "@/server/account";
import { computeKpis } from "@/server/kpi";
import { lifeTouch } from "@/server/life";
import { startLesson, submitStage } from "@/server/lessons";
import { buildHome } from "@/server/profile";
import { finishReview, startReview, studyStats, type ReviewStart } from "@/server/review";
import { reconcileWallets } from "@/server/wallet";
import type { Database, UserDoc } from "@/server/db";
import { dropTestDb, makeTestDb, makeUser } from "./helpers";

let db: Database;
beforeAll(async () => { db = await makeTestDb({ lessons: true }); });
afterAll(async () => { await dropTestDb(db); });

const R = DEFAULT_CONFIG.review;
const NOW = new Date("2027-01-10T03:00:00Z"), TODAY = localDate(NOW, "Asia/Ho_Chi_Minh");
/** Cho người chơi `n` từ đến hạn hôm nay. */
async function withDue(n: number, date = TODAY): Promise<UserDoc> {
  const u = await makeUser(db);
  const words = await db.c.word_bank.find({}).sort({ word_id: 1 }).toArray();
  const unique = [...new Map(words.map((w) => [w.word.toLowerCase(), w])).values()].slice(0, n);
  await db.c.user_word_progress.insertMany(unique.map((w) => ({ ...enrollNewWord(addDays(TODAY, -3)), next_review_date: date, next_review_at: date, user_id: u._id, word_id: w.word_id })));
  return u;
}
const answers = (s: ReviewStart, right = s.questions.length) => s.questions.map((q, i) => ({ qid: q.qid, value: i < right ? q.answer : "sai" }));
const fresh = async (u: UserDoc) => (await db.c.users.findOne({ _id: u._id }))!;

describe("phiên ôn tập (docs/09 đợt 1)", () => {
  it("40 từ đến hạn: ôn hết qua 2 phiên mà không cần mở bài mới, chấm ở server, giữ chuỗi ngày", async () => {
    const u = await withDue(40);
    expect(await studyStats(db, u._id, NOW)).toMatchObject({ due: 40, total: 40, behind: false });
    const a = await startReview(db, u._id, { now: NOW });
    expect(a).toMatchObject({ due: 40 });
    expect(a.questions).toHaveLength(R.session_words);
    const ra = await finishReview(db, u._id, { run_id: a.run_id, answers: answers(a, 18) }, NOW);
    expect(ra).toMatchObject({ correct: 18, total: 20, xp_gained: 18 * R.xp_per_correct, coins_gained: 18 * R.coins_per_correct, due_left: 20, streak: { current: 1 } });
    const b = await startReview(db, u._id, { now: NOW });
    expect(b.questions.some((q) => a.questions.some((x) => x.word_id === q.word_id))).toBe(false);
    expect((await finishReview(db, u._id, { run_id: b.run_id, answers: answers(b) }, NOW)).due_left).toBe(0);
    await expect(startReview(db, u._id, { now: NOW })).rejects.toMatchObject({ code: "NO_CONTENT" });
    const docs = await db.c.user_word_progress.find({ user_id: u._id }).toArray();
    expect(docs.filter((d) => d.level === 1 && d.next_review_at === addDays(TODAY, 3))).toHaveLength(38);
    expect(docs.filter((d) => d.level === 0 && d.wrong_count === 1 && d.next_review_at === addDays(TODAY, 1))).toHaveLength(2);
    expect((await fresh(u)).streak.current).toBe(1); // hai phiên cùng ngày không đếm đôi
    expect((await exportData(db, u._id)).review_runs).toHaveLength(2);
    expect(await reconcileWallets(db)).toEqual([]);
  });

  it("nộp song song một phiên: thưởng một lần, từ chỉ lên một bậc", async () => {
    const u = await withDue(20), s = await startReview(db, u._id, { now: NOW });
    const all = await Promise.all(Array.from({ length: 8 }, () => finishReview(db, u._id, { run_id: s.run_id, answers: answers(s) }, NOW)));
    expect(all.filter((r) => !r.replayed)).toHaveLength(1);
    expect(new Set(all.map((r) => r.xp_gained))).toEqual(new Set([100]));
    expect((await fresh(u)).total_xp).toBe(100);
    expect(await db.c.wallet_transactions.countDocuments({ user_id: u._id, type: "EARN_REVIEW" })).toBe(1);
    expect(await db.c.user_word_progress.countDocuments({ user_id: u._id, level: 1 })).toBe(20);
  });

  it("mở nhiều phiên cùng bộ từ rồi nộp song song: không cày được thưởng", async () => {
    const u = await withDue(20);
    const runs = await Promise.all([1, 2, 3, 4].map(() => startReview(db, u._id, { now: NOW })));
    const all = await Promise.all(runs.map((s) => finishReview(db, u._id, { run_id: s.run_id, answers: answers(s) }, NOW)));
    expect(all.reduce((n, r) => n + r.xp_gained, 0)).toBe(100);
    expect(await db.c.user_word_progress.countDocuments({ user_id: u._id, level: 1 })).toBe(20);
    expect(await reconcileWallets(db)).toEqual([]);
  });

  it("không nộp được phiên của người khác; câu trả lời lạ bị bỏ qua", async () => {
    const u = await withDue(6), other = await makeUser(db), s = await startReview(db, u._id, { now: NOW });
    await expect(finishReview(db, other._id, { run_id: s.run_id, answers: answers(s) }, NOW)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(finishReview(db, u._id, { run_id: "x", answers: [] }, NOW)).rejects.toMatchObject({ code: "NOT_FOUND" });
    const r = await finishReview(db, u._id, { run_id: s.run_id, answers: [{ qid: "lạ", value: "x" }, ...answers(s, 4)] }, NOW);
    expect(r).toMatchObject({ correct: 4, total: 6, streak: null }); // dưới 5 từ đúng: chưa giữ chuỗi
    expect((await fresh(u)).streak.current).toBe(0);
  });

  it("ngày chỉ ôn tập vẫn nối chuỗi và nhận mốc 7 ngày đúng một lần", async () => {
    const u = await withDue(10);
    await db.c.users.updateOne({ _id: u._id }, { $set: { streak: { current: 6, longest: 6, last_completed_date: addDays(TODAY, -1), freeze_shields: 0 } } });
    const s = await startReview(db, u._id, { now: NOW });
    const all = await Promise.all([1, 2, 3].map(() => finishReview(db, u._id, { run_id: s.run_id, answers: answers(s) }, NOW)));
    expect(all[0]!.streak).toMatchObject({ current: 7, milestones: [{ milestone: 7, coins: 50 }] });
    expect(await db.c.wallet_transactions.countDocuments({ user_id: u._id, type: "EARN_STREAK_MILESTONE" })).toBe(1);
  });

  it("chỉ có 1 từ đến hạn vẫn đủ 4 lựa chọn", async () => {
    const u = await withDue(1), s = await startReview(db, u._id, { now: NOW });
    expect(s.questions[0]!.options).toHaveLength(4);
  });
});

describe("lịch ôn khi học bài và chơi thế giới sống", () => {
  it("chơi lại bài trong ngày không đẩy từ lên bậc; từ mới có ngày vào lịch", async () => {
    const u = await makeUser(db);
    const play = async () => {
      const st = await startLesson(db, u._id, { now: NOW, zone: "OFFICE", seed: 5 });
      const { planFor } = await import("../e2e/helpers");
      for (let i = 0; i < 3; i++) await submitStage(db, u._id, { session_id: st.session_id, stage_idx: i, attempt_id: `t${i}`, answers: planFor(st, i).map((q) => ({ qid: q.qid, value: q.answer })) }, NOW);
      const { claimChest } = await import("@/server/lessons"); await claimChest(db, u._id, st.session_id, NOW);
    };
    await play(); await play();
    const docs = await db.c.user_word_progress.find({ user_id: u._id }).toArray();
    expect(docs).toHaveLength(15);
    expect(docs.every((d) => d.level === 0 && d.next_review_at === addDays(TODAY, 1) && d.enrolled_at === TODAY)).toBe(true);
    expect((await buildHome(db, u._id, NOW)).study).toMatchObject({ due: 0, new_today: 15, new_goal: 15, behind: false });
  });

  it("đang dồn từ thì chạm đồ vật không thêm từ mới vào lịch", async () => {
    const calm = await makeUser(db), busy = await withDue(R.behind_at, addDays(TODAY, -1));
    expect(await studyStats(db, busy._id, NOW)).toMatchObject({ behind: true });
    const world = (await db.c.word_bank.find({ lesson_id: (await db.c.word_bank.findOne({ word_id: /^W_/ }))!.lesson_id }).sort({ word_id: -1 }).limit(3).toArray()).map((w) => w.word);
    for (const u of [calm, busy]) await lifeTouch(db, u._id, { place: "TOWN", words: world }, NOW);
    expect(await db.c.user_word_progress.countDocuments({ user_id: calm._id })).toBe(3);
    expect(await db.c.user_word_progress.countDocuments({ user_id: busy._id })).toBe(R.behind_at);
  });
});

describe("KPI giữ chân", () => {
  it("người quay lại chỉ để ôn/nói chuyện/chơi game vẫn được tính, có số riêng cho bài học", async () => {
    const us = await Promise.all([1, 2, 3, 4].map(() => makeUser(db)));
    const ev = (name: string, u: { _id: ObjectId }, d: number) => ({ name, user_id: u._id, ts: NOW, local_date: addDays(TODAY, d), props: {} });
    await db.c.analytics_events.deleteMany({});
    await db.c.analytics_events.insertMany([...us.map((u) => ev("signup_completed", u, -2)), ev("lesson_started", us[0]!, -1), ev("life_finished", us[1]!, -1), ev("review_finished", us[2]!, -1), ev("shop_viewed", us[3]!, -1)] as never[]);
    const k = await computeKpis(db, { from: addDays(TODAY, -2), to: TODAY }, { maxLevel: 30 });
    expect(k.retention.d1).toMatchObject({ value: 0.75, n: 4 });
    expect(k.retention_lesson.d1).toMatchObject({ value: 0.25, n: 4 });
  });
});
