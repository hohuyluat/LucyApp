import { randomUUID } from "node:crypto";
import { ObjectId } from "mongodb";
import { WordSchema, type Lesson, type Word } from "@lucy/schemas";
import { qaLesson, statusOf, validateLesson, type LessonQa } from "@lucy/content";
import type { Database } from "./db";
import { getConfig } from "./config";
import { AppError } from "./errors";
import { auditLog } from "./audit";

type Actor = ObjectId | "cli";
const isProd = () => process.env.NODE_ENV === "production";

/** US-2.6 #2/#4: upsert lessons + word_bank. Bài ĐÃ publish chỉ ghi đè khi `force`. word_id không bị đổi (do lesson-map giữ ổn định). */
export async function loadLessons(db: Database, lessons: Lesson[], o: { force?: boolean; actor?: Actor } = {}): Promise<{ inserted: number; updated: number; skipped: string[] }> {
  let inserted = 0, updated = 0;
  const skipped: string[] = [];
  for (const l of lessons) {
    const cur = await db.c.lessons.findOne({ lesson_id: l.lesson_id });
    if (cur?.is_published && !o.force) { skipped.push(l.lesson_id); continue; }
    if (cur?.is_published && o.force) console.warn(`[force] ghi đè bài đã publish ${l.lesson_id}`);
    const doc = { ...l, is_published: cur?.is_published ?? false, curation: cur?.curation ?? l.curation };
    await db.c.lessons.updateOne({ lesson_id: l.lesson_id }, { $set: doc }, { upsert: true });
    for (const w of l.words) await db.c.word_bank.updateOne({ word_id: w.word_id }, { $set: { ...w, lesson_id: l.lesson_id, zone: l.zone } }, { upsert: true });
    cur ? updated++ : inserted++;
  }
  await auditLog(db, { admin_id: o.actor ?? "cli", action: "content.load", target: `${lessons.length} bài`, diff: { inserted, updated, skipped, force: !!o.force } });
  return { inserted, updated, skipped };
}

export async function qaOne(db: Database, lessonId: string, fetchImpl?: Parameters<typeof qaLesson>[1]["fetch"]): Promise<LessonQa> {
  const l = await db.c.lessons.findOne({ lesson_id: lessonId });
  if (!l) throw new AppError("NOT_FOUND", "Không có bài này");
  const cfg = await getConfig(db);
  return qaLesson(l, { zones: cfg.zones.map((z) => z.zone_id), forbidDevFixture: isProd(), fetch: fetchImpl });
}

export interface LessonRow { lesson_id: string; zone: string; difficulty: number; title_vi: string; state: "DRAFT" | "REVIEWED" | "PUBLISHED"; qa: LessonQa["status"]; image_pct: number; audio_file_pct: number; clip_pct: number; open_reports: number }

export async function listLessonRows(db: Database): Promise<LessonRow[]> {
  const cfg = await getConfig(db);
  const zones = cfg.zones.map((z) => z.zone_id);
  const lessons = await db.c.lessons.find({}).sort({ lesson_id: 1 }).toArray();
  const reports = await db.c.content_reports.aggregate<{ _id: string; n: number }>([{ $match: { status: "OPEN" } }, { $group: { _id: "$lesson_id", n: { $sum: 1 } } }]).toArray();
  const rep = new Map(reports.map((r) => [r._id, r.n]));
  const rows: LessonRow[] = [];
  for (const l of lessons) {
    const q = await qaLesson(l, { zones, forbidDevFixture: isProd() });
    rows.push({ lesson_id: l.lesson_id, zone: l.zone, difficulty: l.difficulty, title_vi: l.title_vi, state: l.is_published ? "PUBLISHED" : l.curation?.status === "REVIEWED" ? "REVIEWED" : "DRAFT", qa: q.status, image_pct: q.stats.image_pct, audio_file_pct: q.stats.audio_file_pct, clip_pct: q.stats.clip_pct, open_reports: rep.get(l.lesson_id) ?? 0 });
  }
  return rows;
}

export async function markReviewed(db: Database, actor: Actor, lessonId: string, checklist: Record<string, boolean>): Promise<void> {
  const need = ["meaning", "pos", "examples", "cloze", "image", "audio", "license"];
  const missing = need.filter((k) => !checklist[k]);
  if (missing.length) throw new AppError("VALIDATION", `Chưa tick đủ checklist: ${missing.join(", ")}`);
  const r = await db.c.lessons.updateOne({ lesson_id: lessonId }, { $set: { curation: { status: "REVIEWED", reviewed_by: String(actor), reviewed_at: new Date().toISOString() } } });
  if (!r.matchedCount) throw new AppError("NOT_FOUND", "Không có bài này");
  await auditLog(db, { admin_id: actor, action: "lesson.review", target: lessonId, diff: { checklist } });
}

/** US-2.10 / 8.2 #3: publish cần QA ≠ FAIL, đã REVIEWED; QA = WARN cần ghi lý do. */
export async function publishLesson(db: Database, actor: Actor, lessonId: string, o: { reason?: string; skipReview?: boolean } = {}): Promise<LessonQa> {
  const l = await db.c.lessons.findOne({ lesson_id: lessonId });
  if (!l) throw new AppError("NOT_FOUND", "Không có bài này");
  const qa = await qaOne(db, lessonId);
  if (qa.status === "FAIL") throw new AppError("VALIDATION", `QA không đạt (FAIL): ${qa.issues.filter((i) => i.level === "ERROR").slice(0, 3).map((i) => i.rule).join(", ")}`);
  if (!o.skipReview && l.curation?.status !== "REVIEWED") throw new AppError("VALIDATION", "Bài chưa được duyệt (REVIEWED)");
  if (qa.status === "WARN" && !o.reason?.trim()) throw new AppError("VALIDATION", "QA có cảnh báo: cần ghi lý do để publish");
  await db.c.lessons.updateOne({ lesson_id: lessonId }, { $set: { is_published: true } });
  await auditLog(db, { admin_id: actor, action: "lesson.publish", target: lessonId, reason: o.reason, diff: { qa: qa.status } });
  return qa;
}

/** Unpublish luôn được; phiên đang chơi dở vẫn hoàn tất (dữ liệu bài đọc từ `lessons` theo lesson_id nhưng chọn bài mới sẽ bỏ qua). */
export async function unpublishLesson(db: Database, actor: Actor, lessonId: string): Promise<void> {
  const r = await db.c.lessons.updateOne({ lesson_id: lessonId }, { $set: { is_published: false } });
  if (!r.matchedCount) throw new AppError("NOT_FOUND", "Không có bài này");
  await auditLog(db, { admin_id: actor, action: "lesson.unpublish", target: lessonId });
}

export interface WordPatch {
  meaning_vi?: string; phonetic?: string | null; pos?: Word["pos"];
  examples?: { id: string; en?: string; vi?: string; tag?: "WORK" | "LIFE" | null }[];
  cloze?: Partial<{ sentence: string; answer: string; distractors: string[]; grammar_note: string | null }>;
  audio_tts?: "BROWSER"; audio_url?: string; audio_source?: { type: string; license: string; attribution: string };
}

/** US-8.3: sửa văn bản; không đổi word_id; validator chạy khi lưu; diff vào nhật ký. */
export async function updateWord(db: Database, actor: Actor, lessonId: string, wordId: string, p: WordPatch): Promise<{ warnings: string[] }> {
  const l = await db.c.lessons.findOne({ lesson_id: lessonId });
  const idx = l?.words.findIndex((w) => w.word_id === wordId) ?? -1;
  if (!l || idx < 0) throw new AppError("NOT_FOUND", "Không có từ này");
  const before = structuredClone(l.words[idx]!);
  const w = structuredClone(before);
  const warnings: string[] = [];
  if (p.meaning_vi !== undefined) w.meaning_vi = p.meaning_vi;
  if (p.phonetic !== undefined) w.phonetic = p.phonetic;
  if (p.pos && p.pos !== w.pos) { w.pos = p.pos; warnings.push("Đổi loại từ ảnh hưởng tới từ nhiễu đã tính sẵn — nên dựng lại nhiễu."); }
  for (const e of p.examples ?? []) {
    const ex = w.examples.find((x) => x.id === e.id);
    if (!ex) throw new AppError("NOT_FOUND", `Không có ví dụ ${e.id}`);
    if (e.en !== undefined) ex.en = e.en;
    if (e.vi !== undefined) ex.vi = e.vi;
    if (e.tag !== undefined) ex.tag = e.tag;
  }
  if (p.cloze && w.drills.cloze) {
    const c = w.drills.cloze;
    if (p.cloze.sentence !== undefined) c.sentence = p.cloze.sentence;
    if (p.cloze.answer !== undefined) c.answer = p.cloze.answer;
    if (p.cloze.distractors !== undefined) c.options.distractors = p.cloze.distractors;
    if (p.cloze.grammar_note !== undefined) c.grammar_note = p.cloze.grammar_note;
  }
  if (p.audio_tts === "BROWSER") w.audio = { url: null, tts: "BROWSER", source: null };
  if (p.audio_url) {
    if (!p.audio_source?.license || !p.audio_source.attribution) throw new AppError("VALIDATION", "Audio tải lên cần giấy phép + ghi công");
    w.audio = { url: p.audio_url, tts: "FILE", source: p.audio_source };
  }
  const parsed = WordSchema.safeParse(w);
  if (!parsed.success) throw new AppError("VALIDATION", parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));
  const next = { ...l, words: l.words.map((x, i) => (i === idx ? parsed.data : x)) };
  const cfg = await getConfig(db);
  const errs = validateLesson(next, { zones: cfg.zones.map((z) => z.zone_id), forbidDevFixture: isProd() }).filter((i) => i.level === "ERROR" && i.word_id === wordId);
  if (errs.length) throw new AppError("VALIDATION", errs.map((e) => `${e.rule}: ${e.message}`).join("; "));
  await db.c.lessons.updateOne({ lesson_id: lessonId }, { $set: { [`words.${idx}`]: parsed.data } });
  await db.c.word_bank.updateOne({ word_id: wordId }, { $set: { ...parsed.data, lesson_id: lessonId, zone: l.zone } });
  await auditLog(db, { admin_id: actor, action: "word.update", target: wordId, diff: { before, after: parsed.data } });
  return { warnings };
}

export interface BulkResult { done: string[]; failed: { lesson_id: string; message: string }[] }

/** Duyệt + phát hành (hoặc gỡ) nhiều bài một lần. Bài QA=FAIL bị bỏ qua, không chặn bài khác. */
export async function bulkPublish(db: Database, actor: Actor, ids: string[], publish: boolean): Promise<BulkResult> {
  const out: BulkResult = { done: [], failed: [] };
  for (const id of ids) {
    try {
      if (publish) {
        // không tự tick checklist: chỉ phát hành bài ĐÃ được người duyệt từng bài (markReviewed với checklist thật)
        const l = await db.c.lessons.findOne({ lesson_id: id }, { projection: { curation: 1 } });
        if (!l) throw new AppError("NOT_FOUND", "Không có bài này");
        if (l.curation?.status !== "REVIEWED") throw new AppError("VALIDATION", "Chưa duyệt: hãy rà checklist từng bài trước");
        await publishLesson(db, actor, id, { reason: "Đã duyệt từng bài" });
      } else await unpublishLesson(db, actor, id);
      out.done.push(id);
    } catch (e) {
      if (!(e instanceof AppError)) throw e;
      out.failed.push({ lesson_id: id, message: e.message });
    }
  }
  return out;
}

// ---- Clip Studio (US-8.4) ----
export type OEmbedCheck = (youtubeId: string) => Promise<{ ok: boolean; reason?: string }>;
export const youtubeOEmbed: OEmbedCheck = async (id) => {
  try {
    const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent("https://www.youtube.com/watch?v=" + id)}`);
    return r.ok ? { ok: true } : { ok: false, reason: r.status === 401 ? "video không cho nhúng" : r.status === 404 ? "video không tồn tại/riêng tư" : `HTTP ${r.status}` };
  } catch (e) { return { ok: false, reason: (e as Error).message }; }
};

export async function setClip(db: Database, actor: Actor, lessonId: string, wordId: string, clip: { youtube_id: string; start_sec: number; end_sec: number; subtitle_en: string; subtitle_vi?: string | null; source?: string | null } | null, check: OEmbedCheck = youtubeOEmbed) {
  const l = await db.c.lessons.findOne({ lesson_id: lessonId });
  const idx = l?.words.findIndex((w) => w.word_id === wordId) ?? -1;
  if (!l || idx < 0) throw new AppError("NOT_FOUND", "Không có từ này");
  const warnings: string[] = [];
  let value: Word["video_clip"] = null;
  if (clip) {
    const len = clip.end_sec - clip.start_sec;
    if (len < 5 || len > 10) throw new AppError("VALIDATION", `Đoạn clip dài ${len.toFixed(1)}s (cần 5–10s)`);
    if (!clip.subtitle_en.trim()) throw new AppError("VALIDATION", "Cần dán phụ đề tiếng Anh thật");
    const word = l.words[idx]!.word.toLowerCase();
    if (!clip.subtitle_en.toLowerCase().includes(word.slice(0, Math.max(3, word.length - 2)))) warnings.push("Phụ đề không chứa từ mục tiêu (hoặc biến cách)");
    const c = await check(clip.youtube_id);
    if (!c.ok) throw new AppError("VALIDATION", `Không dùng được video: ${c.reason}`);
    value = { ...clip, health: { status: "OK", checked_at: new Date().toISOString(), reason: null } };
  }
  await db.c.lessons.updateOne({ lesson_id: lessonId }, { $set: { [`words.${idx}.video_clip`]: value } });
  await db.c.word_bank.updateOne({ word_id: wordId }, { $set: { video_clip: value } });
  await auditLog(db, { admin_id: actor, action: clip ? "clip.set" : "clip.clear", target: wordId, diff: clip });
  return { warnings };
}

export const newAdjustKey = (admin: ObjectId) => `ADJ:${admin}:${randomUUID()}`;
export { statusOf };
