import type { Lesson } from "@lucy/schemas";
import type { FetchLike } from "./sources";
import type { Issue } from "./types";
import { validateLesson, type ValidateOptions } from "./validate";

export type QaStatus = "PASS" | "WARN" | "FAIL";
export interface LessonQa { lesson_id: string; status: QaStatus; issues: Issue[]; stats: { words: number; image_pct: number; audio_file_pct: number; clip_pct: number } }

export function statusOf(issues: readonly Issue[]): QaStatus {
  return issues.some((i) => i.level === "ERROR") ? "FAIL" : issues.length ? "WARN" : "PASS";
}

/** HEAD mọi URL media (US-2.7 #1): 200 + content-type đúng. Chạy theo lịch trong CI để bắt link chết. */
export async function checkMediaUrls(lesson: Lesson, fetchImpl: FetchLike, baseUrl = ""): Promise<Issue[]> {
  const out: Issue[] = [];
  const check = async (url: string | null | undefined, expect: RegExp, word_id: string, rule: string) => {
    if (!url) return;
    const full = url.startsWith("http") ? url : baseUrl + url;
    try {
      const r = await fetchImpl(full, { method: "HEAD" });
      const ct = r.headers.get("content-type") ?? "";
      if (r.status !== 200) out.push({ level: "ERROR", rule, message: `HTTP ${r.status}: ${url}`, lesson_id: lesson.lesson_id, word_id });
      else if (!expect.test(ct)) out.push({ level: "ERROR", rule, message: `content-type "${ct}" không hợp lệ: ${url}`, lesson_id: lesson.lesson_id, word_id });
    } catch (e) {
      out.push({ level: "ERROR", rule, message: `không truy cập được ${url}: ${(e as Error).message}`, lesson_id: lesson.lesson_id, word_id });
    }
  };
  for (const w of lesson.words) {
    await check(w.audio.tts === "FILE" ? w.audio.url : null, /audio|ogg|mpeg|wav/i, w.word_id, "media.audio");
    if (w.image.kind === "PHOTO") await check(w.image.url, /image/i, w.word_id, "media.image");
  }
  return out;
}

export async function qaLesson(lesson: Lesson, opt: ValidateOptions & { fetch?: FetchLike; baseUrl?: string }): Promise<LessonQa> {
  const issues = validateLesson(lesson, opt);
  if (opt.fetch) issues.push(...(await checkMediaUrls(lesson, opt.fetch, opt.baseUrl)));
  const n = lesson.words.length || 1;
  return {
    lesson_id: lesson.lesson_id, status: statusOf(issues), issues,
    stats: {
      words: lesson.words.length,
      image_pct: Math.round((100 * lesson.words.filter((w) => w.image.kind !== "NONE").length) / n),
      audio_file_pct: Math.round((100 * lesson.words.filter((w) => w.audio.tts === "FILE").length) / n),
      clip_pct: Math.round((100 * lesson.words.filter((w) => !!w.video_clip).length) / n),
    },
  };
}

export function qaToHtml(rows: readonly LessonQa[]): string {
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
  const body = rows.map((r) => `<tr><td>${esc(r.lesson_id)}</td><td>${r.status}</td><td>${r.stats.image_pct}%</td><td>${r.stats.audio_file_pct}%</td><td>${r.issues.map((i) => `${i.level} ${esc(i.rule)} ${esc(i.word_id ?? "")}: ${esc(i.message)}`).join("<br>")}</td></tr>`).join("");
  return `<!doctype html><meta charset="utf-8"><title>QA</title><table border="1" cellpadding="4"><tr><th>Bài</th><th>QA</th><th>Hình</th><th>Audio file</th><th>Vấn đề</th></tr>${body}</table>`;
}
