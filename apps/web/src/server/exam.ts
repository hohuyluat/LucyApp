import { ObjectId } from "mongodb";
import { EXAM_SECTIONS, estimateScaled, gradeExam, localDate, newSeed, optionOrder, partsOf, pickExam, pickTasks, type ExamScore, type ExamSection, type TaskMode } from "@lucy/game-engine";
import type { ExamFinishBody, ExamItem, ExamQuestion, ExamStartBody, ExamTask } from "@lucy/schemas";
import type { ClientSession } from "mongodb";
import type { z } from "zod";
import { withTransaction, type Database, type ExamRunDoc } from "./db";
import { getConfig, requireFlag } from "./config";
import { AppError } from "./errors";
import { EXAM_BY_ID, EXAM_ITEMS, EXAM_TASKS } from "./exam-bank";
import { awardProgress, completeStudyDay, trackAward, trackStudyDay, type AwardResult, type StudyDay } from "./progress";
import { track } from "./analytics";
import { getUser } from "./users";

/** Bộ câu gửi cho người làm: KHÔNG có đáp án, giải thích hay bản dịch. */
export interface ExamSetOut {
  id: string;
  part: number;
  photo?: string;
  script?: ExamItem["script"];
  passage?: string;
  table?: ExamItem["table"];
  questions: { qid: string; q: string | null; options: string[] }[];
}
export interface ExamStart { run_id: string; section: ExamSection; minutes: number; seconds_left: number; total: number; sets: ExamSetOut[] }
export interface ExamReviewSet extends Omit<ExamSetOut, "questions"> {
  vi?: string;
  photo_credit?: string;
  source: { license: string; attribution: string };
  questions: (ExamSetOut["questions"][number] & { answer: number; pick: number | null; note: string; why: string[]; evidence?: string; q_vi?: string; options_vi?: string[] })[];
}
export type NoReward = "LATE" | "LOW" | "LIMIT" | null;
export interface ExamResult extends AwardResult, ExamScore {
  section: ExamSection;
  minutes: number;
  /** ước tính 5–495, chỉ có ở bài trộn Nghe hoặc Đọc */
  scaled: number | null;
  /** vì sao không có thưởng */
  no_reward: NoReward;
  streak: StudyDay | null;
  review: ExamReviewSet[];
  replayed?: boolean;
}
export interface ExamInfo {
  minutes: number[];
  rewarded_left: number;
  reward_min_percent: number;
  sections: { id: ExamSection; questions: number; done: number; correct: number; total: number }[];
  recent: { section: ExamSection; minutes: number; correct: number; total: number; percent: number; at: string }[];
  tasks: Record<TaskMode, number>;
}

const SETS = EXAM_ITEMS.map((i) => ({ id: i.id, part: i.part, n: i.questions.length }));
const TASK_MODE: Record<TaskMode, readonly ExamTask["kind"][]> = { SPEAKING: ["READ_ALOUD", "PHOTO_TALK", "ANSWER", "INFO", "OPINION"], WRITING: ["PHOTO_SENTENCE", "EMAIL", "ESSAY"] };
const rewardedToday = (database: Database, userId: ObjectId, today: string, session?: ClientSession) => database.c.exam_runs.countDocuments({ user_id: userId, local_date: today, rewarded: true }, { session });
const pickAt = <T>(xs: readonly T[] | undefined, order: readonly number[]) => xs && order.map((i) => xs[i]!);

function setOut(item: ExamItem, keys: readonly ExamRunDoc["key"][number][]): ExamSetOut {
  return {
    id: item.id, part: item.part, ...(item.photo ? { photo: item.photo.file } : {}), ...(item.script ? { script: item.script } : {}), ...(item.passage ? { passage: item.passage } : {}), ...(item.table ? { table: item.table } : {}),
    questions: keys.map((k) => ({ qid: k.qid, q: item.questions[k.q]!.q, options: pickAt(item.questions[k.q]!.options, k.order)! })),
  };
}

/** Bài chữa: dựng từ kho đề + thứ tự lựa chọn lúc phát. Bộ câu đã bị gỡ khỏi kho (build đề mới) thì không còn bài chữa. */
function reviewOf(run: Pick<ExamRunDoc, "item_ids" | "key">, picks: ReadonlyMap<string, number | null>): ExamReviewSet[] {
  return run.item_ids.flatMap((id) => {
    const item = EXAM_BY_ID.get(id), keys = run.key.filter((k) => k.item === id);
    if (!item || keys.some((k) => !item.questions[k.q])) return [];
    const base = setOut(item, keys);
    return [{
      ...base, vi: item.vi, photo_credit: item.photo && `${item.photo.source.attribution} · ${item.photo.source.license}`, source: { license: item.source.license, attribution: item.source.attribution },
      questions: base.questions.map((q, i) => {
        const k = keys[i]!, src: ExamQuestion = item.questions[k.q]!;
        return { ...q, answer: k.answer, pick: picks.get(k.qid) ?? null, note: src.note, why: pickAt(src.why, k.order) ?? [], evidence: src.evidence, q_vi: src.q_vi, options_vi: pickAt(src.options_vi, k.order) };
      }),
    }];
  });
}

export async function examInfo(database: Database, userId: ObjectId, now = new Date()): Promise<ExamInfo> {
  const cfg = await getConfig(database);
  requireFlag(cfg, "exam_enabled");
  const user = await getUser(database, userId);
  const [runs, used] = await Promise.all([
    database.c.exam_runs.find({ user_id: userId, status: "DONE" }, { projection: { section: 1, minutes: 1, key: 1, picks: 1, completed_at: 1, "result.correct": 1, "result.total": 1, "result.percent": 1 } }).sort({ started_at: -1 }).limit(200).toArray(),
    rewardedToday(database, userId, localDate(now, user.settings.timezone)),
  ]);
  // tính theo Part, kể cả câu làm trong bài trộn
  const per = new Map<number, { correct: number; total: number; seen: Set<string> }>();
  for (const r of runs) for (const k of r.key) {
    const p = per.get(k.part) ?? { correct: 0, total: 0, seen: new Set<string>() };
    p.total++; p.seen.add(k.qid); if (r.picks[k.qid] === k.answer) p.correct++;
    per.set(k.part, p);
  }
  const sections = EXAM_SECTIONS.map((id) => {
    const parts = partsOf(id).map(([p]) => p), sum = (f: (p: number) => number) => parts.reduce((a, p) => a + f(p), 0);
    return { id, questions: sum((p) => SETS.filter((s) => s.part === p).reduce((a, s) => a + s.n, 0)), done: sum((p) => per.get(p)?.seen.size ?? 0), correct: sum((p) => per.get(p)?.correct ?? 0), total: sum((p) => per.get(p)?.total ?? 0) };
  });
  const recent = runs.slice(0, 5).map((r) => { const x = r.result as unknown as ExamScore; return { section: r.section as ExamSection, minutes: r.minutes, correct: x.correct, total: x.total, percent: x.percent, at: r.completed_at!.toISOString() }; });
  const count = (m: TaskMode) => EXAM_TASKS.filter((t) => TASK_MODE[m].includes(t.kind)).length;
  return { minutes: cfg.exam.minutes, rewarded_left: Math.max(0, cfg.exam.rewarded_runs_per_day - used), reward_min_percent: cfg.exam.reward_min_percent, sections, recent, tasks: { SPEAKING: count("SPEAKING"), WRITING: count("WRITING") } };
}

/** Phát một lượt luyện đề cho vừa số phút; ưu tiên câu chưa gặp; đáp án chỉ nằm ở server. */
export async function startExam(database: Database, userId: ObjectId, o: z.infer<typeof ExamStartBody> & { now?: Date; seed?: number }): Promise<ExamStart> {
  const cfg = await getConfig(database);
  requireFlag(cfg, "exam_enabled");
  if (!cfg.exam.minutes.includes(o.minutes)) throw new AppError("VALIDATION", "Thời gian làm bài không hợp lệ");
  const user = await getUser(database, userId), now = o.now ?? new Date(), seed = o.seed ?? newSeed();
  const seen = new Map<string, number>();
  for (const r of await database.c.exam_runs.find({ user_id: userId }, { projection: { item_ids: 1 } }).sort({ started_at: -1 }).limit(300).toArray()) for (const id of r.item_ids) seen.set(id, (seen.get(id) ?? 0) + 1);
  const items = pickExam(SETS, { section: o.section, minutes: o.minutes, seconds: cfg.exam.seconds, seen, seed }).map((s) => EXAM_BY_ID.get(s.id)!);
  if (!items.length) throw new AppError("NO_CONTENT", "Phần này chưa có câu hỏi");
  let n = 0;
  const key = items.flatMap((item) => item.questions.map((q, i) => {
    const order = optionOrder(q.options.length, seed + ++n);
    return { qid: `${item.id}:${i}`, item: item.id, q: i, part: item.part, answer: order.indexOf(q.answer), order };
  }));
  const _id = new ObjectId();
  await database.c.exam_runs.insertOne({
    _id, user_id: userId, section: o.section, minutes: o.minutes, item_ids: items.map((i) => i.id), key, picks: {}, status: "OPEN", rewarded: false,
    local_date: localDate(now, user.settings.timezone), result: null, deadline_at: new Date(now.getTime() + o.minutes * 60_000), started_at: now, completed_at: null,
  });
  return { run_id: String(_id), section: o.section, minutes: o.minutes, seconds_left: o.minutes * 60, total: key.length, sets: items.map((i) => setOut(i, key.filter((k) => k.item === i.id))) };
}

/** Chấm ở server, thưởng và giữ chuỗi ngày — MỘT transaction, idempotent theo lượt. Nộp trễ, đúng quá ít hoặc quá số lượt/ngày: vẫn chấm, không thưởng. */
export async function finishExam(database: Database, userId: ObjectId, body: z.infer<typeof ExamFinishBody>, now = new Date()): Promise<ExamResult> {
  const missing = () => new AppError("NOT_FOUND", "Lượt làm bài không tồn tại");
  if (!ObjectId.isValid(body.run_id)) throw missing();
  const runId = new ObjectId(body.run_id), cfg = await getConfig(database), E = cfg.exam;
  requireFlag(cfg, "exam_enabled");
  const { user, result } = await withTransaction(database, async (s) => {
    const { c } = database;
    const user = await c.users.findOne({ _id: userId }, { session: s });
    const run = await c.exam_runs.findOne({ _id: runId, user_id: userId }, { session: s });
    if (!run || !user) throw missing();
    if (run.status === "DONE") return { user, result: { ...(run.result as unknown as Omit<ExamResult, "review">), review: reviewOf(run, new Map(Object.entries(run.picks))), replayed: true } };
    const today = localDate(now, user.settings.timezone);
    const known = new Set(run.key.map((k) => k.qid)), picks = new Map(body.answers.filter((a) => known.has(a.qid)).map((a) => [a.qid, a.pick]));
    const score = gradeExam(run.key, picks);
    const late = now.getTime() > run.deadline_at.getTime() + E.grace_seconds * 1000;
    const no_reward: NoReward = late ? "LATE" : score.correct === 0 || score.percent < E.reward_min_percent ? "LOW" : (await rewardedToday(database, userId, today, s)) >= E.rewarded_runs_per_day ? "LIMIT" : null;
    const paid = no_reward ? 0 : score.correct;
    const award = await awardProgress(database, s, user, cfg, { xp: paid * E.xp_per_correct, coinsRaw: paid * E.coins_per_correct, coinType: "EARN_EXAM", coinKey: `EXAM:${userId}:${run._id}`, today, ref: { run_id: String(run._id), section: run.section }, now });
    const streak = paid >= E.streak_min_correct ? await completeStudyDay(database, s, user, cfg, { today, refId: String(run._id), now }) : null;
    const section = run.section as ExamSection;
    const saved = { ...award, ...score, section, minutes: run.minutes, scaled: section === "LISTENING" || section === "READING" ? estimateScaled(score.percent) : null, no_reward, streak };
    const upd = await c.exam_runs.updateOne({ _id: run._id, status: "OPEN" }, { $set: { status: "DONE", picks: Object.fromEntries(picks), rewarded: !no_reward, local_date: today, result: saved as unknown as Record<string, unknown>, completed_at: now } }, { session: s });
    if (upd.modifiedCount !== 1) throw new AppError("CONFLICT", "Bài đã được nộp");
    return { user, result: { ...saved, review: reviewOf(run, picks) } as ExamResult };
  });
  if (!(result as ExamResult).replayed) {
    await track(database, "exam_finished", user, { section: result.section, minutes: result.minutes, correct: result.correct, total: result.total }, { now, session_id: body.run_id });
    await trackStudyDay(database, user, result.streak ?? undefined, now);
    await trackAward(database, user, result, now);
  }
  return result;
}

/** Bài Nói/Viết: chỉ phát đề kèm bài mẫu, KHÔNG ghi gì vào DB (người học tự chấm theo thang điểm ngay trên máy). */
export async function examTasks(database: Database, mode: TaskMode, minutes: number, seed = newSeed()): Promise<{ mode: TaskMode; minutes: number; tasks: ExamTask[] }> {
  const cfg = await getConfig(database);
  requireFlag(cfg, "exam_enabled");
  if (!cfg.exam.minutes.includes(minutes)) throw new AppError("VALIDATION", "Thời gian làm bài không hợp lệ");
  return { mode, minutes, tasks: pickTasks(EXAM_TASKS, mode, minutes, seed) };
}
