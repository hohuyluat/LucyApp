import { createHash } from "node:crypto";
import { ObjectId, type ClientSession } from "mongodb";
import {
  applyReview, buildStagePlan, chestReward, enrollNewWord, gradeStage, isPerWordQuestion, localDate, mulberry32, newSeed, onLessonCompleted, pickChestTier, pickLesson, scoreStage, starsFor,
  unlockedZoneIds, wordCorrectInStage, STAGES_PER_LESSON, type LessonCandidate, type Question, type SrsProgress,
} from "@lucy/game-engine";
import type { BankWord, Lesson, Word } from "@lucy/schemas";
import { withTransaction, type Database, type LessonSessionDoc, type UserDoc, type WordProgressDoc } from "./db";
import { getConfig } from "./config";
import { env } from "./env";
import { AppError } from "./errors";
import { awardProgress, trackAward, type AwardResult } from "./progress";
import { consumeItem } from "./inventory";
import { track } from "./analytics";
import { credit } from "./wallet";
import { getUser } from "./users";

const SESSION_TTL_MS = 24 * 3600 * 1000;

export interface StartResult {
  session_id: string;
  resumed: boolean;
  lesson: { lesson_id: string; zone: string; title_vi: string; title_en: string; words: Word[] };
  review_words: Word[];
  bank: BankWord[];
  seed: number;
  stages: { idx: number; correct: number; total: number }[];
  next_stage: number | null;
  status: LessonSessionDoc["status"];
}

const toBank = (w: Word): BankWord => ({ word_id: w.word_id, word: w.word, pos: w.pos, meaning_vi: w.meaning_vi, image: w.image });

async function buildBank(database: Database, words: readonly Word[], session?: ClientSession): Promise<Map<string, BankWord>> {
  const ids = new Set<string>();
  for (const w of words) for (const d of w.distractor_ids) ids.add(d);
  for (const w of words) ids.delete(w.word_id);
  const docs = ids.size ? await database.c.word_bank.find({ word_id: { $in: [...ids] } }, { session }).toArray() : [];
  const bank = new Map<string, BankWord>(docs.map((d) => [d.word_id, toBank(d)]));
  for (const w of words) bank.set(w.word_id, toBank(w));
  return bank;
}

async function loadSessionContext(database: Database, sess: LessonSessionDoc, s?: ClientSession) {
  const lesson = await database.c.lessons.findOne({ lesson_id: sess.lesson_id }, { session: s });
  if (!lesson) throw new AppError("NOT_FOUND", "Bài học không còn tồn tại");
  const reviewDocs = sess.review_word_ids.length ? await database.c.word_bank.find({ word_id: { $in: sess.review_word_ids } }, { session: s }).toArray() : [];
  const reviewWords = sess.review_word_ids.map((id) => reviewDocs.find((d) => d.word_id === id)).filter((x): x is NonNullable<typeof x> => !!x);
  const bank = await buildBank(database, [...lesson.words, ...reviewWords], s);
  return { lesson, reviewWords, bank };
}

function planFor(ctx: Awaited<ReturnType<typeof loadSessionContext>>, sess: LessonSessionDoc, stageIdx: number, reviewCap: number): Question[] {
  return buildStagePlan({ lesson: ctx.lesson, reviewWords: ctx.reviewWords, bank: ctx.bank, seed: sess.seed, stageIdx, reviewCapSession: reviewCap });
}

const sessionView = (sess: LessonSessionDoc, resumed: boolean, ctx: Awaited<ReturnType<typeof loadSessionContext>>): StartResult => ({
  session_id: String(sess._id),
  resumed,
  lesson: { lesson_id: ctx.lesson.lesson_id, zone: ctx.lesson.zone, title_vi: ctx.lesson.title_vi, title_en: ctx.lesson.title_en, words: ctx.lesson.words },
  review_words: ctx.reviewWords,
  bank: [...ctx.bank.values()],
  seed: sess.seed,
  stages: sess.stages.map((st) => ({ idx: st.idx, correct: st.correct, total: st.total })),
  next_stage: sess.status === "IN_PROGRESS" ? sess.stages.length : null,
  status: sess.status,
});

/** BR-01 / US-7.3: tiếp tục phiên đang chơi (< 24h) hoặc chọn bài ngẫu nhiên có trọng số và tạo phiên mới. */
export async function startLesson(database: Database, userId: ObjectId, opts: { zone?: string; now?: Date; seed?: number } = {}): Promise<StartResult> {
  const { c } = database;
  const now = opts.now ?? new Date();
  const cfg = await getConfig(database);
  const user = await getUser(database, userId);
  const today = localDate(now, user.settings.timezone);

  const open = await c.lesson_sessions.findOne({ user_id: userId, status: "IN_PROGRESS" });
  if (open) {
    if (now.getTime() - open.started_at.getTime() < SESSION_TTL_MS) return sessionView(open, true, await loadSessionContext(database, open));
    await c.lesson_sessions.updateOne({ _id: open._id, status: "IN_PROGRESS" }, { $set: { status: "ABANDONED" } });
  }

  if (opts.zone && !cfg.zones.some((z) => z.zone_id === opts.zone)) throw new AppError("VALIDATION", "Vùng học không tồn tại");
  if (opts.zone && !unlockedZoneIds(cfg.zones, user.level, cfg.levels.max_level).includes(opts.zone)) throw new AppError("LEVEL_TOO_LOW", "Vùng học chưa mở khóa");

  const lessons = await c.lessons.find({ is_published: true }, { projection: { lesson_id: 1, zone: 1, difficulty: 1, is_published: 1 } }).toArray();
  const history = await c.lesson_sessions.find({ user_id: userId, status: { $ne: "ABANDONED" } }, { projection: { lesson_id: 1, local_date: 1, started_at: 1 } }).sort({ started_at: -1 }).toArray();
  const lastPlayed = new Map<string, string>();
  for (const h of history) if (!lastPlayed.has(h.lesson_id)) lastPlayed.set(h.lesson_id, h.local_date);
  const candidates: LessonCandidate[] = lessons.map((l) => ({ lesson_id: l.lesson_id, zone: l.zone, difficulty: l.difficulty, is_published: true, last_played_date: lastPlayed.get(l.lesson_id) ?? null }));

  const seed = opts.seed ?? newSeed();
  const lessonId = pickLesson(candidates, {
    level: user.level, toeic_target: user.toeic_target, today, zones: cfg.zones, maxLevel: cfg.levels.max_level,
    recentIds: [...new Set(history.map((h) => h.lesson_id))], zoneFilter: opts.zone ?? null, seed,
  });
  if (!lessonId) throw new AppError("NO_CONTENT", "Chưa có bài học nào được publish");
  const lesson = (await c.lessons.findOne({ lesson_id: lessonId }))!;

  // Từ ôn SRS: đến hạn, quá hạn lâu nhất trước, loại từ của bài này; chốt vào session.
  const lessonWordIds = new Set(lesson.words.map((w) => w.word_id));
  const due = cfg.economy.review_cap_session > 0
    ? await c.user_word_progress.find({ user_id: userId, next_review_at: { $lte: today } }).sort({ next_review_at: 1 }).limit(cfg.economy.review_cap_session + lessonWordIds.size).toArray()
    : [];
  // từ của thế giới sống có thể trùng CHỮ với từ trong bài (mã khác nhau): bỏ để đề không có hai lựa chọn giống nhau
  const lessonText = new Set(lesson.words.map((w) => w.word.toLowerCase()));
  const sameText = new Set((await c.word_bank.find({ word_id: { $in: due.map((d) => d.word_id) } }, { projection: { word_id: 1, word: 1 } }).toArray()).filter((w) => lessonText.has(w.word.toLowerCase())).map((w) => w.word_id));
  const reviewIds = due.map((d) => d.word_id).filter((id) => !lessonWordIds.has(id) && !sameText.has(id)).slice(0, cfg.economy.review_cap_session);

  const doc: Omit<LessonSessionDoc, "_id"> = {
    user_id: userId, lesson_id: lessonId, zone: lesson.zone, seed, local_date: today, status: "IN_PROGRESS",
    word_ids: lesson.words.map((w) => w.word_id), review_word_ids: reviewIds, stages: [], accuracy: null, stars: null, chest_result: null, started_at: now, completed_at: null,
  };
  try {
    const res = await c.lesson_sessions.insertOne(doc as LessonSessionDoc);
    const sess = { ...doc, _id: res.insertedId } as LessonSessionDoc;
    await track(database, "lesson_started", user, { lesson_id: lessonId, zone: lesson.zone, resumed: false }, { now, session_id: String(sess._id) });
    return sessionView(sess, false, await loadSessionContext(database, sess));
  } catch (e) {
    // đua nhau tạo phiên: partial unique index chặn → trả phiên đã có
    const existing = await c.lesson_sessions.findOne({ user_id: userId, status: "IN_PROGRESS" });
    if (existing) return sessionView(existing, true, await loadSessionContext(database, existing));
    throw e;
  }
}

export interface StageResult extends AwardResult {
  stage_idx: number;
  correct: number;
  total: number;
  results: { qid: string; correct: boolean }[];
  lesson_completed: boolean;
  accuracy?: number;
  stars?: number;
  streak?: { current: number; longest: number; shields_used: number; broke: boolean; milestones: { milestone: number; coins: number }[] };
  lesson_id?: string;
  replayed?: boolean;
}

/** US-4.8 / 5.4: chấm lại ở server và ghi điểm — MỘT transaction, idempotent theo (user, session, stage). */
export async function submitStage(
  database: Database,
  userId: ObjectId,
  body: { session_id: string; stage_idx: number; attempt_id: string; answers: { qid: string; value: string; ms?: number }[] },
  now: Date = new Date(),
): Promise<StageResult> {
  if (!ObjectId.isValid(body.session_id)) throw new AppError("NOT_FOUND", "Phiên chơi không tồn tại");
  const sessionId = new ObjectId(body.session_id);
  const cfg = await getConfig(database);
  const eco = cfg.economy;

  const result = await withTransaction(database, async (s) => {
    const { c } = database;
    const sess = await c.lesson_sessions.findOne({ _id: sessionId, user_id: userId }, { session: s });
    if (!sess) throw new AppError("NOT_FOUND", "Phiên chơi không tồn tại");

    const done = sess.stages.find((x) => x.idx === body.stage_idx);
    if (done) return { ...(done.result as unknown as StageResult), replayed: true };
    if (sess.status !== "IN_PROGRESS") throw new AppError("CONFLICT", "Phiên chơi đã kết thúc");
    if (body.stage_idx !== sess.stages.length) throw new AppError("VALIDATION", "Phải nộp các chặng theo thứ tự");

    const user = await c.users.findOne({ _id: userId }, { session: s });
    if (!user) throw new AppError("NOT_FOUND", "Không tìm thấy người dùng");
    const today = localDate(now, user.settings.timezone);

    const ctx = await loadSessionContext(database, sess, s);
    const plan = planFor(ctx, sess, body.stage_idx, eco.review_cap_session);
    const graded = gradeStage(plan, body.answers);
    const score = scoreStage(graded.perQuestion.map((q) => q.correct), eco);

    // SRS theo từ: sai nếu có ≥ 1 sai trong chặng
    const byWord = new Map<string, boolean[]>();
    // câu "Nối cặp" gom nhiều từ nên không tính vào SRS của riêng từ nào (vẫn tính điểm/độ chính xác)
    for (const q of graded.perQuestion) if (isPerWordQuestion(q.type)) byWord.set(q.word_id, [...(byWord.get(q.word_id) ?? []), q.correct]);
    const progressDocs = await c.user_word_progress.find({ user_id: userId, word_id: { $in: [...byWord.keys()] } }, { session: s }).toArray();
    const existing = new Map(progressDocs.map((p) => [p.word_id, p]));
    const ops = [...byWord.entries()].map(([wordId, flags]) => {
      const ok = wordCorrectInStage(flags);
      const prev = existing.get(wordId);
      const base: SrsProgress = prev ?? enrollNewWord(today);
      const next = prev ? applyReview(prev, ok, today) : ok ? base : { ...base, wrong_count: 1 };
      const { _id: _ignored, user_id: _u, word_id: _w, ...rest } = next as WordProgressDoc;
      return { updateOne: { filter: { user_id: userId, word_id: wordId }, update: { $set: { ...rest, next_review_at: next.next_review_date } }, upsert: true } };
    });
    if (ops.length) await c.user_word_progress.bulkWrite(ops, { session: s });

    const award = await awardProgress(database, s, user, cfg, {
      xp: score.xp, coinsRaw: score.coinsRaw, coinType: "EARN_STAGE", coinKey: `STAGE:${userId}:${sess._id}:${body.stage_idx}`, today,
      ref: { session_id: String(sess._id), stage: body.stage_idx }, now,
    });

    const result: StageResult = {
      ...award,
      stage_idx: body.stage_idx,
      correct: score.correct,
      total: score.total,
      results: graded.perQuestion.map((q) => ({ qid: q.qid, correct: q.correct })),
      lesson_completed: false,
      lesson_id: sess.lesson_id,
    };

    const isLast = body.stage_idx === STAGES_PER_LESSON - 1;
    let sessionUpdate: Record<string, unknown> = {};
    if (isLast) {
      const prior = sess.stages.reduce((a, x) => ({ correct: a.correct + x.correct, total: a.total + x.total }), { correct: 0, total: 0 });
      const totalQ = prior.total + score.total;
      const accuracy = totalQ ? (prior.correct + score.correct) / totalQ : 0;
      const stars = starsFor(accuracy, eco);
      const milestones = Object.keys(eco.streak_milestones).map(Number);
      const upd = onLessonCompleted(user.streak, today, milestones);
      const reached: { milestone: number; coins: number }[] = [];
      for (const m of upd.milestonesReached) {
        const coins = eco.streak_milestones[String(m)] ?? 0;
        if (coins > 0) await credit(database, s, { userId, amount: coins, type: "EARN_STREAK_MILESTONE", key: `STREAK:${userId}:${m}`, ref: { milestone: m }, now });
        reached.push({ milestone: m, coins });
      }
      await c.users.updateOne({ _id: userId }, { $set: { streak: upd.state }, $inc: { "stats.lessons_completed": 1 } }, { session: s });
      if (upd.shieldsUsed > 0) {
        // US-6.9 #3: Khiên bị trừ tự động qua consumeItem (chỉ trừ số đang có trong kho)
        const owned = (await c.user_inventory.findOne({ user_id: userId, sku: "SHIELD_STREAK" }, { session: s }))?.quantity ?? 0;
        const n = Math.min(owned, upd.shieldsUsed);
        if (n > 0) await consumeItem(database, s, { userId, sku: "SHIELD_STREAK", qty: n, key: `SHIELD:${userId}:${sess._id}`, ref: { session_id: String(sess._id) }, now });
      }
      result.lesson_completed = true;
      result.accuracy = accuracy;
      result.stars = stars;
      result.streak = { current: upd.state.current, longest: upd.state.longest, shields_used: upd.shieldsUsed, broke: upd.brokeStreak, milestones: reached };
      sessionUpdate = { status: "STAGES_DONE", accuracy, stars, completed_at: now };
    }

    // guard idempotent cuối: chỉ ghi nếu chặng chưa có trong session
    const rec = { idx: body.stage_idx, status: "DONE" as const, correct: score.correct, total: score.total, xp: score.xp, coins: award.coins_gained, coins_capped: award.coins_capped, completed_at: now, result: result as unknown as Record<string, unknown> };
    const upd = await c.lesson_sessions.updateOne(
      { _id: sess._id, status: "IN_PROGRESS", "stages.idx": { $ne: body.stage_idx } },
      { $push: { stages: rec }, ...(Object.keys(sessionUpdate).length ? { $set: sessionUpdate } : {}) },
      { session: s },
    );
    if (upd.modifiedCount !== 1) throw new AppError("CONFLICT", "Chặng đã được nộp");
    return result;
  });

  if (!result.replayed) {
    const user = await database.c.users.findOne({ _id: userId }, { projection: { settings: 1 } });
    if (user) {
      const sid = body.session_id;
      await track(database, "stage_completed", user, { lesson_id: result.lesson_id, stage: result.stage_idx, correct: result.correct, total: result.total, coins_capped: result.coins_capped }, { now, session_id: sid });
      if (result.lesson_completed) {
        await track(database, "lesson_completed", user, { lesson_id: result.lesson_id, stars: result.stars, accuracy: Math.round((result.accuracy ?? 0) * 100) / 100 }, { now, session_id: sid });
        if (result.streak?.broke) await track(database, "streak_broken", user, {}, { now });
        if (result.streak?.shields_used) await track(database, "shield_used", user, { count: result.streak.shields_used }, { now });
      }
      await trackAward(database, user, result, now);
    }
  }
  return result;
}

export interface ChestResult extends AwardResult {
  replayed?: boolean;
  accuracy: number;
  /** loại rương đã rút (quyết định ở server theo phiên, không phụ thuộc client) */
  chest: { id: string; name_vi: string; mult: number };
}

/** Số ngẫu nhiên [0,1) gắn với phiên + bí mật của server: client không đoán trước được và không thể "reroll" bằng cách chọn lúc mở. */
function chestRoll(sessionId: ObjectId): number {
  const h = createHash("sha256").update(`${sessionId}:chest:${env().JWT_SECRET}`).digest();
  return mulberry32(h.readUInt32BE(0))();
}

/** Mở rương cuối bài (TS §4.3): cần đủ 3 chặng; idempotent theo CHEST:{user}:{session}. */
export async function claimChest(database: Database, userId: ObjectId, sessionIdStr: string, now: Date = new Date()): Promise<ChestResult> {
  if (!ObjectId.isValid(sessionIdStr)) throw new AppError("NOT_FOUND", "Phiên chơi không tồn tại");
  const sessionId = new ObjectId(sessionIdStr);
  const cfg = await getConfig(database);
  const result = await withTransaction(database, async (s) => {
    const { c } = database;
    const sess = await c.lesson_sessions.findOne({ _id: sessionId, user_id: userId }, { session: s });
    if (!sess) throw new AppError("NOT_FOUND", "Phiên chơi không tồn tại");
    if (sess.status === "CHEST_CLAIMED" && sess.chest_result) return { ...(sess.chest_result as unknown as ChestResult), replayed: true };
    if (sess.status !== "STAGES_DONE") throw new AppError("CONFLICT", "Cần hoàn thành đủ 3 chặng trước khi mở rương");
    const user = await c.users.findOne({ _id: userId }, { session: s });
    if (!user) throw new AppError("NOT_FOUND", "Không tìm thấy người dùng");
    const today = localDate(now, user.settings.timezone);
    const accuracy = sess.accuracy ?? 0;
    const tier = pickChestTier(cfg.economy.chest_tiers, accuracy >= cfg.economy.chest_accuracy_threshold, chestRoll(sess._id));
    const reward = chestReward(accuracy, cfg.economy, tier.mult);
    const award = await awardProgress(database, s, user, cfg, { xp: reward.xp, coinsRaw: reward.coinsRaw, coinType: "EARN_CHEST", coinKey: `CHEST:${userId}:${sess._id}`, today, ref: { session_id: String(sess._id), tier: tier.id }, now });
    const result: ChestResult = { ...award, accuracy, chest: { id: tier.id, name_vi: tier.name_vi, mult: tier.mult } };
    const upd = await c.lesson_sessions.updateOne({ _id: sess._id, status: "STAGES_DONE" }, { $set: { status: "CHEST_CLAIMED", chest_result: result as unknown as Record<string, unknown> } }, { session: s });
    if (upd.modifiedCount !== 1) throw new AppError("CONFLICT", "Rương đã được mở");
    return { ...result, lesson_id: sess.lesson_id } as ChestResult & { lesson_id: string };
  });
  if (!result.replayed) {
    const user = await database.c.users.findOne({ _id: userId }, { projection: { settings: 1 } });
    if (user) {
      await track(database, "chest_opened", user, { lesson_id: (result as { lesson_id?: string }).lesson_id }, { now, session_id: sessionIdStr });
      await trackAward(database, user, result, now);
    }
  }
  return result;
}

export type { Lesson, UserDoc };
