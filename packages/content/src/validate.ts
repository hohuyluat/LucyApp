import { DEV_FIXTURE_LICENSE, POS, type Lesson, type Word } from "@lucy/schemas";
import { findTarget, tokenize } from "./inflect";
import { familyForms } from "./drills";
import type { Issue } from "./types";

export interface ValidateOptions {
  zones: readonly string[];
  /** production: dữ liệu DEV-FIXTURE bị coi là lỗi */
  forbidDevFixture?: boolean;
}

const BLANK = "_____";

/** US-2.1 / TS §3.3: trả danh sách lỗi (ERROR) và cảnh báo (WARN) có `lesson_id`, `word_id`, `rule`. */
export function validateLesson(lesson: Lesson, opt: ValidateOptions): Issue[] {
  const out: Issue[] = [];
  const add = (level: Issue["level"], rule: string, message: string, word_id?: string) => out.push({ level, rule, message, lesson_id: lesson.lesson_id, word_id });

  if (lesson.words.length !== 15) add("ERROR", "lesson.word_count", `Bài phải có đúng 15 từ (đang có ${lesson.words.length})`);
  if (!Number.isInteger(lesson.difficulty) || lesson.difficulty < 1 || lesson.difficulty > 5) add("ERROR", "lesson.difficulty", "difficulty phải thuộc 1..5");
  if (!opt.zones.includes(lesson.zone)) add("ERROR", "lesson.zone", `zone "${lesson.zone}" không thuộc danh sách`);

  const ids = new Set<string>();
  const surface = new Set<string>();
  for (const w of lesson.words) {
    const wid = w.word_id;
    if (ids.has(wid)) add("ERROR", "word.id_unique", `word_id trùng: ${wid}`, wid);
    ids.add(wid);
    if (surface.has(w.word.toLowerCase())) add("ERROR", "word.duplicate_in_lesson", `Từ trùng trong bài: ${w.word}`, wid);
    surface.add(w.word.toLowerCase());
    if (!(POS as readonly string[]).includes(w.pos)) add("ERROR", "word.pos", `pos không hợp lệ: ${w.pos}`, wid);
    if (!w.meaning_vi?.trim()) add("ERROR", "word.meaning_vi", "Thiếu meaning_vi", wid);
    if (!w.phonetic) add("WARN", "word.phonetic", "Thiếu phiên âm", wid);
    if (w.distractor_ids.length < 6) add("WARN", "word.distractors", `Chỉ có ${w.distractor_ids.length}/6 từ nhiễu cùng loại (kho còn nhỏ)`, wid);

    if (w.examples.length === 0) add("ERROR", "word.examples", "Cần ≥ 1 câu ví dụ", wid);
    else if (w.examples.length < 2) add("WARN", "word.examples_count", "Nên có ≥ 2 câu ví dụ", wid);
    for (const ex of w.examples) {
      if (!ex.vi?.trim()) add("ERROR", "example.vi", `Ví dụ ${ex.id} thiếu bản dịch Việt`, wid);
      const n = tokenize(ex.en).length;
      if (n < 4 || n > 12) add("ERROR", "example.length", `Ví dụ ${ex.id} dài ${n} từ (cần 4–12)`, wid);
      if (!ex.source?.license || !ex.source?.attribution) add("ERROR", "license.example", `Ví dụ ${ex.id} thiếu giấy phép/ghi công`, wid);
      if (opt.forbidDevFixture && ex.source?.license === DEV_FIXTURE_LICENSE) add("ERROR", "license.dev_fixture", "Dữ liệu DEV-FIXTURE không được publish ở production", wid);
    }
    if (w.audio?.tts === "FILE") {
      if (!w.audio.url) add("ERROR", "audio.url", "audio.tts=FILE nhưng thiếu url", wid);
      if (!w.audio.source?.license || !w.audio.source?.attribution) add("ERROR", "license.audio", "Audio thiếu giấy phép/ghi công", wid);
    }
    if (w.image?.kind === "PHOTO" && (!w.image.source?.license || !w.image.source?.attribution)) add("ERROR", "license.image", "Ảnh thiếu giấy phép/ghi công", wid);

    const c = w.drills?.cloze;
    if (c) {
      if (c.sentence.split(BLANK).length !== 2) add("ERROR", "cloze.blank", "Câu cloze phải có đúng một '_____'", wid);
      if (c.options.distractors.length !== 3 || new Set(c.options.distractors).size !== 3) add("ERROR", "cloze.distractors", "Cần đúng 3 nhiễu khác nhau", wid);
      if (c.options.distractors.map((d) => d.toLowerCase()).includes(c.answer.toLowerCase())) add("ERROR", "cloze.answer_in_distractors", "Đáp án nằm trong nhiễu", wid);
      if (!w.examples.some((e) => e.id === c.example_id)) add("ERROR", "cloze.example_ref", "example_id không trỏ tới ví dụ nào", wid);
      if (c.options.kind === "FORM") {
        const fam = w.word_family ? familyForms({ word: w.word, pos: w.pos, family: w.word_family }) : [];
        if (fam.length < 3) add("ERROR", "cloze.form_family", "Chế độ FORM cần word_family ≥ 3 dạng khác nhau", wid);
      }
      // một đáp án duy nhất: nhiễu không được là biến cách hợp lệ của từ
      for (const d of c.options.distractors) if (findTarget(c.sentence.replace(BLANK, d), w.word, w.pos)) add("ERROR", "cloze.ambiguous", `Nhiễu "${d}" cũng là dạng hợp lệ của từ`, wid);
    }
    const r = w.drills?.reply;
    if (r) {
      if (r.distractors.length < 2) add("ERROR", "reply.distractors", "Reply cần ≥ 2 nhiễu", wid);
      if (r.distractors.includes(r.correct)) add("ERROR", "reply.correct_in_distractors", "Đáp án reply trùng nhiễu", wid);
    }
    const v = w.video_clip;
    if (v) {
      const len = v.end_sec - v.start_sec;
      if (len < 5 || len > 10) add("ERROR", "video.length", `Clip dài ${len}s (cần 5–10s)`, wid);
      if (!v.subtitle_en?.trim()) add("ERROR", "video.subtitle", "Thiếu subtitle_en", wid);
    }
  }
  return out;
}

/** Cảnh báo từ trùng giữa các bài (US-2.1 §3.3). */
export function crossLessonDuplicates(lessons: readonly Lesson[]): Issue[] {
  const seen = new Map<string, string>();
  const out: Issue[] = [];
  for (const l of lessons) for (const w of l.words) {
    const k = w.word.toLowerCase();
    const prev = seen.get(k);
    if (prev && prev !== l.lesson_id) out.push({ level: "WARN", rule: "word.duplicate_across_lessons", message: `"${w.word}" trùng với bài ${prev}`, lesson_id: l.lesson_id, word_id: w.word_id });
    else seen.set(k, l.lesson_id);
  }
  return out;
}

export const hasErrors = (issues: readonly Issue[]) => issues.some((i) => i.level === "ERROR");
export type { Word };
