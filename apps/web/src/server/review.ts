import { ObjectId } from "mongodb";
import { applyReview, buildReviewPlan, gradeChoices, isDue, localDate, MASTERED_LEVEL, newSeed, type Question } from "@lucy/game-engine";
import type { ReviewFinishBody } from "@lucy/schemas";
import type { z } from "zod";
import { withTransaction, type Database, type WordProgressDoc } from "./db";
import { getConfig } from "./config";
import { AppError } from "./errors";
import { buildBank } from "./lessons";
import { awardProgress, completeStudyDay, trackAward, trackStudyDay, type AwardResult, type StudyDay } from "./progress";
import { track } from "./analytics";
import { getUser } from "./users";
import { ensureWorld } from "./world";

/** Tình hình từ vựng của một người, tính thẳng từ lịch ôn nên không bao giờ lệch. */
export interface StudyStats {
  due: number;
  /** mọi từ đã gặp = mastered + learning */
  total: number;
  mastered: number;
  learning: number;
  /** sai từ 2 lần trở lên và chưa qua được bậc đầu */
  hard: number;
  new_today: number;
  new_goal: number;
  /** bỏ lỡ nhiều từ của những hôm trước: nên ôn trước khi học từ mới */
  behind: boolean;
}
export interface ReviewStart { run_id: string; questions: Question[]; due: number }
export interface ReviewResult extends AwardResult {
  correct: number;
  total: number;
  /** số từ còn đến hạn sau phiên này */
  due_left: number;
  results: { qid: string; correct: boolean }[];
  streak: StudyDay | null;
  replayed?: boolean;
}

export async function studyStats(database: Database, userId: ObjectId, now = new Date()): Promise<StudyStats> {
  const [cfg, user] = await Promise.all([getConfig(database), getUser(database, userId)]);
  const today = localDate(now, user.settings.timezone);
  const count = (cond: unknown) => ({ $sum: { $cond: [cond, 1, 0] } });
  const [r] = await database.c.user_word_progress.aggregate<Record<"total" | "due" | "overdue" | "mastered" | "hard" | "new_today", number>>([
    { $match: { user_id: userId } },
    { $group: {
      _id: null, total: { $sum: 1 }, due: count({ $lte: ["$next_review_at", today] }), overdue: count({ $lt: ["$next_review_at", today] }), mastered: count({ $gte: ["$level", MASTERED_LEVEL] }),
      hard: count({ $and: [{ $gte: ["$wrong_count", 2] }, { $eq: ["$level", 0] }] }), new_today: count({ $eq: ["$enrolled_at", today] }),
    } },
  ]).toArray();
  const s = r ?? { total: 0, due: 0, overdue: 0, mastered: 0, hard: 0, new_today: 0 };
  return { due: s.due, total: s.total, mastered: s.mastered, learning: s.total - s.mastered, hard: s.hard, new_today: s.new_today, new_goal: cfg.review.new_words_goal, behind: s.overdue >= cfg.review.behind_at };
}

/** Phát một phiên ôn: từ quá hạn lâu nhất trước. Không trả thưởng nên mở bao nhiêu phiên cũng vô hại. */
export async function startReview(database: Database, userId: ObjectId, o: { now?: Date; seed?: number } = {}): Promise<ReviewStart> {
  const cfg = await getConfig(database), user = await getUser(database, userId), now = o.now ?? new Date();
  const today = localDate(now, user.settings.timezone), size = cfg.review.session_words;
  await ensureWorld(database);
  const filter = { user_id: userId, next_review_at: { $lte: today } };
  const [due, count] = await Promise.all([
    database.c.user_word_progress.find(filter).sort({ next_review_at: 1, level: 1, word_id: 1 }).limit(size * 2).toArray(),
    database.c.user_word_progress.countDocuments(filter),
  ]);
  const docs = new Map((await database.c.word_bank.find({ word_id: { $in: due.map((d) => d.word_id) } }).toArray()).map((w) => [w.word_id, w]));
  // cùng một chữ có thể nằm ở bài học lẫn thế giới sống: mỗi phiên chỉ hỏi một lần
  const seen = new Set<string>();
  const items = due.flatMap((d) => {
    const word = docs.get(d.word_id), text = word?.word.toLowerCase();
    if (!word || !text || seen.has(text)) return [];
    seen.add(text);
    return [{ word, level: d.level }];
  }).slice(0, size);
  if (!items.length) throw new AppError("NO_CONTENT", "Chưa có từ nào đến hạn ôn");
  // phiên rất ngắn: mượn vài từ khác làm lựa chọn sai
  const fillers = items.length < 4 ? (await database.c.word_bank.aggregate<(typeof items)[number]["word"]>([{ $sample: { size: 12 } }]).toArray()).filter((w) => !seen.has(w.word.toLowerCase())) : [];
  const questions = buildReviewPlan({ items, fillers, bank: await buildBank(database, items.map((x) => x.word)), seed: o.seed ?? newSeed() });
  const run_id = new ObjectId();
  await database.c.review_runs.insertOne({ _id: run_id, user_id: userId, key: questions.map((q) => ({ qid: q.qid, word_id: q.word_id, answer: q.answer })), status: "OPEN", local_date: today, result: null, started_at: now, completed_at: null });
  return { run_id: String(run_id), questions, due: count };
}

/**
 * Chấm lại ở server, cập nhật lịch ôn, trả thưởng và giữ chuỗi ngày — MỘT transaction, idempotent theo phiên.
 * Chỉ từ CÒN đến hạn lúc nộp mới lên bậc và có thưởng, nên mở nhiều phiên cùng bộ từ không cày được.
 */
export async function finishReview(database: Database, userId: ObjectId, body: z.infer<typeof ReviewFinishBody>, now = new Date()): Promise<ReviewResult> {
  if (!ObjectId.isValid(body.run_id)) throw new AppError("NOT_FOUND", "Phiên ôn không tồn tại");
  const runId = new ObjectId(body.run_id), cfg = await getConfig(database);
  const { user, result } = await withTransaction(database, async (s) => {
    const { c } = database;
    const user = await c.users.findOne({ _id: userId }, { session: s });
    const run = await c.review_runs.findOne({ _id: runId, user_id: userId }, { session: s });
    if (!run || !user) throw new AppError("NOT_FOUND", "Phiên ôn không tồn tại");
    if (run.status === "DONE") return { user, result: { ...(run.result as unknown as ReviewResult), replayed: true } };
    const today = localDate(now, user.settings.timezone);
    const graded = gradeChoices(run.key, body.answers);
    const okBy = new Map(graded.results.map((r) => [r.qid, r.correct]));
    const progress = new Map((await c.user_word_progress.find({ user_id: userId, word_id: { $in: run.key.map((k) => k.word_id) } }, { session: s }).toArray()).map((p) => [p.word_id, p]));
    let earned = 0;
    const ops = run.key.flatMap((k) => {
      const p = progress.get(k.word_id);
      if (!p || !isDue(p, today)) return [];
      const ok = !!okBy.get(k.qid);
      if (ok) earned++;
      const { _id: _i, user_id: _u, word_id: _w, ...next } = applyReview(p, ok, today) as WordProgressDoc;
      return [{ updateOne: { filter: { user_id: userId, word_id: k.word_id }, update: { $set: { ...next, next_review_at: next.next_review_date } } } }];
    });
    if (ops.length) await c.user_word_progress.bulkWrite(ops, { session: s });
    const award = await awardProgress(database, s, user, cfg, {
      xp: earned * cfg.review.xp_per_correct, coinsRaw: earned * cfg.review.coins_per_correct, coinType: "EARN_REVIEW", coinKey: `REVIEW:${userId}:${run._id}`, today, ref: { run_id: String(run._id) }, now,
    });
    const streak = earned >= cfg.review.streak_min_correct ? await completeStudyDay(database, s, user, cfg, { today, refId: String(run._id), now }) : null;
    const due_left = await c.user_word_progress.countDocuments({ user_id: userId, next_review_at: { $lte: today } }, { session: s });
    const result: ReviewResult = { ...award, correct: graded.correct, total: graded.total, results: graded.results, due_left, streak };
    const upd = await c.review_runs.updateOne({ _id: run._id, status: "OPEN" }, { $set: { status: "DONE", local_date: today, result: result as unknown as Record<string, unknown>, completed_at: now } }, { session: s });
    if (upd.modifiedCount !== 1) throw new AppError("CONFLICT", "Phiên ôn đã được nộp");
    return { user, result };
  });
  if (!(result as ReviewResult).replayed) {
    await track(database, "review_finished", user, { correct: result.correct, total: result.total, due_left: result.due_left }, { now, session_id: body.run_id });
    await trackStudyDay(database, user, result.streak ?? undefined, now);
    await trackAward(database, user, result, now);
  }
  return result;
}
