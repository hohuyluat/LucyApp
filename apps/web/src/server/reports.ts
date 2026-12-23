import { ObjectId } from "mongodb";
import type { Database, UserDoc } from "./db";
import { AppError } from "./errors";
import { track } from "./analytics";
import { auditLog } from "./audit";

export const REPORT_LIMIT_PER_DAY = 10;
export const HOT_THRESHOLD = 5;

export async function createReport(db: Database, user: Pick<UserDoc, "_id" | "settings">, b: { word_id: string; kind: string; note?: string }, now = new Date()) {
  const since = new Date(now.getTime() - 24 * 3600_000);
  if ((await db.c.content_reports.countDocuments({ user_id: user._id, created_at: { $gte: since } })) >= REPORT_LIMIT_PER_DAY) throw new AppError("RATE_LIMITED", `Tối đa ${REPORT_LIMIT_PER_DAY} báo lỗi mỗi ngày`);
  const w = await db.c.word_bank.findOne({ word_id: b.word_id }, { projection: { lesson_id: 1 } });
  if (!w) throw new AppError("NOT_FOUND", "Không tìm thấy từ");
  // ghi chú là văn bản thuần, cắt độ dài; hiển thị luôn qua React (thoát HTML)
  await db.c.content_reports.insertOne({ user_id: user._id, word_id: b.word_id, lesson_id: w.lesson_id, kind: b.kind, note: (b.note ?? "").slice(0, 200), status: "OPEN", created_at: now });
  await track(db, "content_reported", user, { kind: b.kind }, { now });
}

/** US-8.6 #2–3: gộp theo từ; ≥ 5 báo cáo OPEN = nổi bật. */
export async function listReports(db: Database, status: "OPEN" | "FIXED" | "REJECTED" = "OPEN") {
  const rows = await db.c.content_reports.aggregate<{ _id: string; lesson_id: string; count: number; kinds: string[]; last: Date; notes: string[]; ids: ObjectId[] }>([
    { $match: { status } },
    { $group: { _id: "$word_id", lesson_id: { $first: "$lesson_id" }, count: { $sum: 1 }, kinds: { $addToSet: "$kind" }, last: { $max: "$created_at" }, notes: { $push: "$note" }, ids: { $push: "$_id" } } },
    { $sort: { count: -1, last: -1 } }, { $limit: 200 },
  ]).toArray();
  return rows.map((r) => ({ word_id: r._id, lesson_id: r.lesson_id, count: r.count, kinds: r.kinds, last: r.last, notes: r.notes.filter(Boolean).slice(0, 5), ids: r.ids.map(String), hot: status === "OPEN" && r.count >= HOT_THRESHOLD }));
}

export async function setReportsStatus(db: Database, adminId: ObjectId, wordId: string, status: "FIXED" | "REJECTED" | "OPEN") {
  const r = await db.c.content_reports.updateMany({ word_id: wordId, status: { $ne: status } }, { $set: { status, resolved_at: new Date() } });
  await auditLog(db, { admin_id: adminId, action: "report.status", target: wordId, diff: { status, count: r.modifiedCount } });
  return r.modifiedCount;
}

// ---- phản hồi trong app (US-9.4) ----
export async function feedbackDue(db: Database, userId: ObjectId, completed: number): Promise<3 | 10 | null> {
  const done = new Set((await db.c.feedback.find({ user_id: userId }, { projection: { milestone: 1 } }).toArray()).map((f) => f.milestone));
  if (completed >= 10 && !done.has(10)) return 10;
  if (completed >= 3 && !done.has(3)) return 3;
  return null;
}

export async function submitFeedback(db: Database, userId: ObjectId, b: { score: number; comment?: string; lesson_id?: string; milestone: 3 | 10 }) {
  try {
    await db.c.feedback.insertOne({ user_id: userId, milestone: b.milestone, score: b.score, comment: b.comment ?? "", lesson_id: b.lesson_id ?? null, created_at: new Date() });
  } catch (e) {
    if ((e as { code?: number }).code === 11000) return; // mỗi mốc hỏi một lần
    throw e;
  }
}
export async function dismissFeedback(db: Database, userId: ObjectId, milestone: 3 | 10) {
  await submitFeedback(db, userId, { score: 0, milestone }).catch(() => {});
}

export async function feedbackSummary(db: Database) {
  const rows = await db.c.feedback.find({ score: { $gt: 0 } }).sort({ created_at: -1 }).limit(200).toArray();
  const lessonIds = [...new Set(rows.map((r) => r.lesson_id).filter(Boolean))] as string[];
  const lessons = await db.c.lessons.find({ lesson_id: { $in: lessonIds } }, { projection: { lesson_id: 1, zone: 1, difficulty: 1 } }).toArray();
  const by = new Map(lessons.map((l) => [l.lesson_id, l]));
  const group = new Map<string, { sum: number; n: number }>();
  for (const r of rows) {
    const l = r.lesson_id ? by.get(r.lesson_id as string) : null;
    const k = l ? `${l.zone} · độ khó ${l.difficulty}` : "(không rõ)";
    const g = group.get(k) ?? { sum: 0, n: 0 };
    g.sum += r.score as number; g.n++;
    group.set(k, g);
  }
  const avg = rows.length ? rows.reduce((a, r) => a + (r.score as number), 0) / rows.length : null;
  return { avg, n: rows.length, by_group: [...group.entries()].map(([k, g]) => ({ group: k, avg: g.sum / g.n, n: g.n })), recent: rows.slice(0, 50).map((r) => ({ score: r.score, comment: r.comment, lesson_id: r.lesson_id, milestone: r.milestone, created_at: r.created_at })) };
}
