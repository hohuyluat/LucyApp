import { ObjectId } from "mongodb";
import { buildArcadeRounds, gradeArcade, localDate, mulberry32, newSeed, shuffle, unlockedZoneIds, difficultyBand, ARCADE_GAMES, ARCADE_SPEC, type ArcadeGame, type ArcadeRound } from "@lucy/game-engine";
import type { ArcadeStartBody, Word } from "@lucy/schemas";
import type { z } from "zod";
import { withTransaction, type Database } from "./db";
import { getConfig, requireFlag } from "./config";
import { AppError } from "./errors";
import { awardProgress, trackAward, type AwardResult } from "./progress";
import { track } from "./analytics";
import { getUser } from "./users";
import { ensureWorld, worldGroups } from "./world";

/** Số từ tối đa đưa vào một lượt (đủ đa dạng nhiễu mà câu trả về vẫn nhỏ). */
const POOL_SIZE = 40;
/** Số lượt gần nhất xét để tránh lặp từ. */
const RECENT_RUNS = 12;
/** Tối đa chừng này phần câu hỏi là từ người chơi từng làm sai khi học. */
const WEAK_SHARE = 0.3;

/**
 * Bộ từ riêng cho từng người chơi:
 *  - ưu tiên vài từ hay sai (ôn lại), tối đa WEAK_SHARE;
 *  - còn lại: từ CHƯA hỏi trước, rồi từ hỏi lâu nhất, trải đều qua các bài (chủ đề) và xáo ngẫu nhiên.
 * Các từ đứng đầu là từ được hỏi, phần còn lại làm nhiễu.
 */
async function personalWords(database: Database, userId: ObjectId, lessonWords: string[][], seed: number, rounds: number): Promise<string[]> {
  const rng = mulberry32(seed ^ 0x5f3759df);
  const history = await database.c.arcade_runs.find({ user_id: userId }, { projection: { word_ids: 1, rounds: 1 } }).sort({ started_at: -1 }).limit(RECENT_RUNS).toArray();
  // lượt gần nhất = thứ hạng nhỏ nhất; từ chưa từng hỏi không có thứ hạng
  const askedAgo = new Map<string, number>();
  history.forEach((r, ago) => r.word_ids.slice(0, r.rounds).forEach((id: string) => { if (!askedAgo.has(id)) askedAgo.set(id, ago); }));
  const missed = await database.c.user_word_progress.find({ user_id: userId, wrong_count: { $gt: 0 } }, { projection: { word_id: 1 } }).sort({ wrong_count: -1 }).limit(50).toArray();
  const available = new Set(lessonWords.flat());
  const weak = shuffle(missed.map((m) => m.word_id).filter((id) => available.has(id) && (askedAgo.get(id) ?? Infinity) >= 1), rng).slice(0, Math.floor(rounds * WEAK_SHARE));
  const picked = new Set(weak);
  // trải đều qua các bài: mỗi vòng lấy một từ từ mỗi bài, bài nào xáo riêng
  const perLesson = lessonWords.map((ws) => shuffle(ws.filter((id) => !picked.has(id)), rng));
  const spread: string[] = [];
  for (let i = 0; perLesson.some((l) => i < l.length); i++) for (const l of perLesson) if (i < l.length) spread.push(l[i]!);
  // ổn định theo thứ tự trải đều: từ hỏi lâu nhất (hoặc chưa hỏi) lên trước
  const rank = (id: string) => askedAgo.get(id) ?? Infinity;
  spread.sort((a, b) => (rank(a) === rank(b) ? 0 : rank(a) < rank(b) ? 1 : -1));
  return [...weak, ...spread].slice(0, POOL_SIZE);
}

export interface ArcadeStart { run_id: string; game: ArcadeGame; lives: number; rounds: ArcadeRound[]; rewarded_left: number }
export interface ArcadeResult extends AwardResult {
  game: ArcadeGame;
  correct: number;
  played: number;
  best_combo: number;
  score: number;
  /** false = đã hết lượt có thưởng trong ngày */
  rewarded: boolean;
  missed: { word_id: string; word: string; meaning_vi: string }[];
  replayed?: boolean;
}
export interface ArcadeInfo {
  rewarded_left: number;
  rewarded_per_day: number;
  best: Record<ArcadeGame, number>;
  /** chủ đề đã mở khóa, kèm số từ đã phát hành */
  topics: { id: string; name_vi: string; words: number }[];
  /** số từ theo gói độ khó (trong các chủ đề đã mở) */
  packs: Record<Pack, number>;
}
export type ArcadeOptions = z.infer<typeof ArcadeStartBody>;
type Pack = ArcadeOptions["difficulty"];
/** Gói EASY/MEDIUM/HARD chọn theo độ khó của bài; MIX dùng luật theo level như bài học. */
const PACK_LEVELS: Record<Exclude<Pack, "MIX">, [number, number]> = { EASY: [1, 2], MEDIUM: [3, 3], HARD: [4, 5] };
const MIN_WORDS = 4;

const rewardedToday = (database: Database, userId: ObjectId, today: string, session?: Parameters<Parameters<typeof withTransaction>[1]>[0]) =>
  database.c.arcade_runs.countDocuments({ user_id: userId, local_date: today, rewarded: true }, { session });

export async function arcadeInfo(database: Database, userId: ObjectId, now = new Date()): Promise<ArcadeInfo> {
  const cfg = await getConfig(database);
  requireFlag(cfg, "arcade_enabled");
  const user = await getUser(database, userId);
  const used = await rewardedToday(database, userId, localDate(now, user.settings.timezone));
  const top = await database.c.arcade_runs.aggregate<{ _id: ArcadeGame; best: number }>([{ $match: { user_id: userId, status: "DONE" } }, { $group: { _id: "$game", best: { $max: "$result.score" } } }]).toArray();
  const best = Object.fromEntries(ARCADE_GAMES.map((g) => [g, top.find((x) => x._id === g)?.best ?? 0])) as Record<ArcadeGame, number>;
  const zones = unlockedZoneIds(cfg.zones, user.level, cfg.levels.max_level);
  const lessons = await database.c.lessons.find({ is_published: true, zone: { $in: zones } }, { projection: { zone: 1, difficulty: 1, "words.word_id": 1, "words.word": 1 } }).toArray();
  const taught = new Set(lessons.flatMap((l) => l.words.map((w) => w.word.toLowerCase())));
  const perZone = new Map<string, number>();
  const packs: Record<Pack, number> = { EASY: 0, MEDIUM: 0, HARD: 0, MIX: 0 };
  for (const l of lessons) {
    perZone.set(l.zone, (perZone.get(l.zone) ?? 0) + l.words.length);
    if (l.difficulty <= 2) packs.EASY += l.words.length;
    if (l.difficulty === 3) packs.MEDIUM += l.words.length;
    if (l.difficulty >= 4) packs.HARD += l.words.length;
  }
  // từ của thế giới sống (đồ vật, hành động) là từ cơ bản → tính vào gói Dễ
  for (const [z, ids] of worldGroups(zones, taught)) { perZone.set(z, (perZone.get(z) ?? 0) + ids.length); }
  packs.EASY += new Set(worldGroups(zones, taught).flatMap(([, ids]) => ids)).size;
  packs.MIX = packs.EASY + packs.MEDIUM + packs.HARD;
  const topics = [{ id: "ALL", name_vi: "Tất cả chủ đề", words: packs.MIX }, ...cfg.zones.filter((z) => zones.includes(z.zone_id)).map((z) => ({ id: z.zone_id, name_vi: z.name_vi, words: perZone.get(z.zone_id) ?? 0 }))];
  return { rewarded_left: Math.max(0, cfg.arcade.rewarded_runs_per_day - used), rewarded_per_day: cfg.arcade.rewarded_runs_per_day, best, topics, packs };
}

/** Giữ đúng thứ tự `ids` để đề dựng lại lúc chấm giống hệt lúc phát. */
async function wordsByIds(database: Database, ids: string[], session?: Parameters<Parameters<typeof withTransaction>[1]>[0]): Promise<Word[]> {
  const docs = await database.c.word_bank.find({ word_id: { $in: ids } }, { session }).toArray();
  const byId = new Map(docs.map((d) => [d.word_id, d]));
  return ids.map((id) => byId.get(id)).filter((x): x is NonNullable<typeof x> => !!x);
}

/** Phát một lượt chơi: từ lấy từ các bài đã publish ở vùng người chơi đã mở. */
export async function startArcade(database: Database, userId: ObjectId, game: ArcadeGame, o: { now?: Date; seed?: number; difficulty?: Pack; zone?: string } = {}): Promise<ArcadeStart> {
  const cfg = await getConfig(database);
  requireFlag(cfg, "arcade_enabled");
  const now = o.now ?? new Date();
  const user = await getUser(database, userId);
  const today = localDate(now, user.settings.timezone);
  const unlocked = unlockedZoneIds(cfg.zones, user.level, cfg.levels.max_level);
  const difficulty = o.difficulty ?? "MIX";
  const zone = o.zone ?? "ALL";
  if (zone !== "ALL" && !unlocked.includes(zone)) throw new AppError("VALIDATION", "Chủ đề này chưa mở khóa");
  const zones = zone === "ALL" ? unlocked : [zone];
  const open = await database.c.lessons.find({ is_published: true, zone: { $in: zones } }, { projection: { difficulty: 1, "words.word_id": 1, "words.word": 1 } }).sort({ lesson_id: 1 }).toArray();
  let lessons = open;
  if (difficulty === "MIX") {
    // vui là chính: không hỏi từ quá khó so với level (kho còn nhỏ thì dùng tất cả)
    const [, hardest] = difficultyBand(user.level, user.toeic_target);
    const fitting = open.filter((l) => l.difficulty <= hardest);
    lessons = fitting.length * 15 >= POOL_SIZE ? fitting : open;
  } else {
    const [lo, hi] = PACK_LEVELS[difficulty];
    lessons = open.filter((l) => l.difficulty >= lo && l.difficulty <= hi);
  }
  const seed = o.seed ?? newSeed();
  // từ của các phòng và thị trấn cũng vào trò chơi (bỏ từ trùng với bài học để đề không có hai đáp án giống nhau)
  await ensureWorld(database);
  const world = difficulty === "MIX" || difficulty === "EASY" ? worldGroups(zones, new Set(lessons.flatMap((l) => l.words.map((w) => w.word.toLowerCase())))) : [];
  const seen = new Set<string>(), groups = [...lessons.map((l) => l.words.map((w) => w.word_id)), ...world.map(([, ids]) => ids)].map((ids) => ids.filter((id) => !seen.has(id) && !!seen.add(id)));
  const wordIds = await personalWords(database, userId, groups, seed, cfg.arcade.rounds);
  if (wordIds.length < MIN_WORDS) throw new AppError("NO_CONTENT", "Gói hoặc chủ đề này chưa đủ từ. Hãy chọn gói hoặc chủ đề khác.");
  const rounds = buildArcadeRounds({ game, words: await wordsByIds(database, wordIds), seed, count: cfg.arcade.rounds });
  if (rounds.length === 0) throw new AppError("NO_CONTENT", "Gói hoặc chủ đề này chưa đủ từ. Hãy chọn gói hoặc chủ đề khác.");
  const res = await database.c.arcade_runs.insertOne({
    _id: new ObjectId(), user_id: userId, game, seed, word_ids: wordIds, rounds: cfg.arcade.rounds, lives: cfg.arcade.lives,
    status: "OPEN", rewarded: false, local_date: today, result: null, started_at: now, completed_at: null, pack: difficulty, zone,
  });
  const used = await rewardedToday(database, userId, today);
  return { run_id: String(res.insertedId), game, lives: cfg.arcade.lives, rounds, rewarded_left: Math.max(0, cfg.arcade.rewarded_runs_per_day - used) };
}

/** Chấm lại ở server và trả thưởng — MỘT transaction, idempotent theo lượt chơi. */
export async function finishArcade(database: Database, userId: ObjectId, body: { run_id: string; answers: { rid: string; value: string; ms?: number; hope?: boolean }[] }, now: Date = new Date()): Promise<ArcadeResult> {
  if (!ObjectId.isValid(body.run_id)) throw new AppError("NOT_FOUND", "Lượt chơi không tồn tại");
  const runId = new ObjectId(body.run_id);
  const cfg = await getConfig(database);
  requireFlag(cfg, "arcade_enabled");

  const result = await withTransaction(database, async (s) => {
    const { c } = database;
    const run = await c.arcade_runs.findOne({ _id: runId, user_id: userId }, { session: s });
    if (!run) throw new AppError("NOT_FOUND", "Lượt chơi không tồn tại");
    if (run.status === "DONE") return { ...(run.result as unknown as ArcadeResult), replayed: true };
    const user = await c.users.findOne({ _id: userId }, { session: s });
    if (!user) throw new AppError("NOT_FOUND", "Không tìm thấy người dùng");
    const today = localDate(now, user.settings.timezone);

    const words = await wordsByIds(database, run.word_ids, s);
    const rounds = buildArcadeRounds({ game: run.game, words, seed: run.seed, count: run.rounds });
    const graded = gradeArcade(rounds, body.answers, run.lives, ARCADE_SPEC[run.game].pace);
    // đếm lượt đã thưởng trong cùng transaction: hai lượt nộp đồng thời cùng ghi vào user → một bên phải chạy lại
    const rewarded = graded.correct > 0 && (await rewardedToday(database, userId, today, s)) < cfg.arcade.rewarded_runs_per_day;
    const award = await awardProgress(database, s, user, cfg, {
      xp: rewarded ? graded.correct * cfg.arcade.xp_per_correct : 0,
      coinsRaw: rewarded ? graded.correct * cfg.arcade.coins_per_correct : 0,
      coinType: "EARN_ARCADE", coinKey: `ARCADE:${userId}:${run._id}`, today, ref: { run_id: String(run._id), game: run.game }, now,
    });
    const byId = new Map(words.map((w) => [w.word_id, w]));
    const result: ArcadeResult = {
      ...award, game: run.game, correct: graded.correct, played: graded.played, best_combo: graded.best_combo, score: graded.score, rewarded,
      missed: graded.wrong_word_ids.map((id) => ({ word_id: id, word: byId.get(id)!.word, meaning_vi: byId.get(id)!.meaning_vi })),
    };
    const upd = await c.arcade_runs.updateOne({ _id: run._id, status: "OPEN" }, { $set: { status: "DONE", rewarded, local_date: today, result: result as unknown as Record<string, unknown>, completed_at: now } }, { session: s });
    if (upd.modifiedCount !== 1) throw new AppError("CONFLICT", "Lượt chơi đã được nộp");
    return result;
  });

  if (!result.replayed) {
    const user = await database.c.users.findOne({ _id: userId }, { projection: { settings: 1 } });
    if (user) {
      await track(database, "arcade_finished", user, { game: result.game, correct: result.correct, played: result.played }, { now, session_id: body.run_id });
      await trackAward(database, user, result, now);
    }
  }
  return result;
}
