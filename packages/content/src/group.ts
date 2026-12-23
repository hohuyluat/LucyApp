import type { Word } from "@lucy/schemas";
import { hashString } from "./reply";
import type { WordRow } from "./types";

export interface LessonMap {
  /** lesson_id → danh sách từ theo thứ tự (word_id = `${lesson_id}_wNN`) */
  lessons: Record<string, { zone: string; difficulty: number; words: string[] }>;
}

export interface GroupResult {
  lessons: { lesson_id: string; zone: string; difficulty: number; rows: WordRow[] }[];
  leftovers: WordRow[];
  map: LessonMap;
}

const idFor = (n: number) => `L${String(n).padStart(3, "0")}`;
export const wordIdOf = (lessonId: string, idx: number) => `${lessonId}_w${String(idx + 1).padStart(2, "0")}`;

/** Trộn theo loại từ (round-robin) để mỗi bài có nhiều `pos` nhất có thể, xác định theo từ. */
function mixByPos(rows: WordRow[]): WordRow[] {
  const buckets = new Map<string, WordRow[]>();
  for (const r of [...rows].sort((a, b) => a.word.localeCompare(b.word))) buckets.set(r.pos, [...(buckets.get(r.pos) ?? []), r]);
  const order = [...buckets.keys()].sort();
  const out: WordRow[] = [];
  for (let i = 0; out.length < rows.length; i++) for (const k of order) { const b = buckets.get(k)!; if (b[i]) out.push(b[i]!); }
  return out;
}

/**
 * US-2.6: gom bài 15 từ theo zone + difficulty. Bài/ID đã có được GIỮ NGUYÊN (không đổi word_id đã có tiến độ);
 * chỉ từ mới được gom vào bài mới. Từ lẻ (< 15) trả về `leftovers`.
 */
export function groupLessons(rows: readonly WordRow[], existing: LessonMap = { lessons: {} }): GroupResult {
  const byWord = new Map(rows.map((r) => [r.word, r]));
  const map: LessonMap = { lessons: {} };
  const used = new Set<string>();
  const out: GroupResult["lessons"] = [];
  let maxN = 0;

  for (const [lid, l] of Object.entries(existing.lessons)) {
    maxN = Math.max(maxN, Number(lid.slice(1)));
    const present = l.words.filter((w) => byWord.has(w));
    if (present.length !== l.words.length) { map.lessons[lid] = l; continue; } // bài có từ bị xóa khỏi CSV: giữ nguyên bản ghi cũ, không dựng lại
    map.lessons[lid] = l;
    l.words.forEach((w) => used.add(w));
    out.push({ lesson_id: lid, zone: l.zone, difficulty: l.difficulty, rows: l.words.map((w) => byWord.get(w)!) });
  }

  const fresh = rows.filter((r) => !used.has(r.word));
  const groups = new Map<string, WordRow[]>();
  for (const r of fresh) groups.set(`${r.zone}|${r.difficulty}`, [...(groups.get(`${r.zone}|${r.difficulty}`) ?? []), r]);
  const leftovers: WordRow[] = [];
  for (const key of [...groups.keys()].sort()) {
    const mixed = mixByPos(groups.get(key)!);
    const full = Math.floor(mixed.length / 15) * 15;
    for (let i = 0; i < full; i += 15) {
      const chunk = mixed.slice(i, i + 15);
      const lid = idFor(++maxN);
      const [zone, diff] = key.split("|") as [string, string];
      map.lessons[lid] = { zone, difficulty: Number(diff), words: chunk.map((c) => c.word) };
      out.push({ lesson_id: lid, zone, difficulty: Number(diff), rows: chunk });
    }
    leftovers.push(...mixed.slice(full));
  }
  out.sort((a, b) => a.lesson_id.localeCompare(b.lesson_id));
  return { lessons: out, leftovers, map };
}

/** US-2.6 #3: ≥ 6 nhiễu, cùng pos, ưu tiên cùng zone; xác định theo hash. */
export function computeDistractors(word: { word_id: string; pos: Word["pos"]; zone: string }, all: readonly { word_id: string; pos: Word["pos"]; zone: string }[], n = 6): string[] {
  const cands = all.filter((c) => c.word_id !== word.word_id && c.pos === word.pos);
  const score = (c: (typeof cands)[number]) => (c.zone === word.zone ? 0 : 1);
  return cands.sort((a, b) => score(a) - score(b) || hashString(word.word_id + a.word_id) - hashString(word.word_id + b.word_id)).slice(0, n).map((c) => c.word_id);
}
