import { DEV_FIXTURE_LICENSE, type Lesson, type Word } from "@lucy/schemas";
import { buildCloze, buildReplyDrill, drillReport, type DrillReport } from "./drills";
import { computeDistractors, groupLessons, wordIdOf, type LessonMap } from "./group";
import { imageFromHint, fetchAudio, type MediaStore } from "./media";
import { selectExamples, type FetchLike } from "./sources";
import type { DictionarySource, Issue, SentenceSource, WordRow } from "./types";
import { crossLessonDuplicates, hasErrors, validateLesson } from "./validate";

export interface BuildInput {
  rows: WordRow[];
  zones: string[];
  dictionary: DictionarySource | null;
  sentences: SentenceSource[];
  existingMap?: LessonMap;
  blocklist?: string[];
  /** nguồn của chính danh sách từ + nghĩa Việt (US-2.2 #3) */
  wordlistSource: { type: string; license: string; attribution: string };
  media?: { store: MediaStore; fetch: FetchLike } | null;
  forbidDevFixture?: boolean;
}

export interface MissingWord { word: string; reason: string }
export interface Coverage { total: number; phonetic: number; examples2: number; audioFile: number; audioBrowser: number; image: number }

export interface BuildResult {
  lessons: Lesson[];
  map: LessonMap;
  missing: MissingWord[];
  leftovers: string[];
  coverage: Coverage;
  drills: DrillReport;
  issues: Issue[];
  warnings: string[];
}

/** US-2.3/2.5/2.6/2.11: dựng toàn bộ kho từ CSV + nguồn mở + luật. Xác định: cùng đầu vào → cùng đầu ra. Từ thiếu dữ liệu vào `missing`, không bịa. */
export async function buildContent(inp: BuildInput): Promise<BuildResult> {
  const grouped = groupLessons(inp.rows, inp.existingMap);
  const missing: MissingWord[] = [];
  const cov: Coverage = { total: 0, phonetic: 0, examples2: 0, audioFile: 0, audioBrowser: 0, image: 0 };
  const enriched = new Map<string, Word>();

  const allWordMeta = grouped.lessons.flatMap((l) => l.rows.map((r, i) => ({ word_id: wordIdOf(l.lesson_id, i), pos: r.pos, zone: l.zone, word: r.word })));

  for (const l of grouped.lessons) {
    for (let i = 0; i < l.rows.length; i++) {
      const r = l.rows[i]!;
      const word_id = wordIdOf(l.lesson_id, i);
      const dict = inp.dictionary ? await inp.dictionary.lookup(r.word, r.pos) : null;

      let cands: ReturnType<typeof selectExamples> = [];
      for (const s of inp.sentences) {
        cands = selectExamples(await s.find(r.word, r.pos), r.word, r.pos, { blocklist: inp.blocklist, meaning: r.meaning_vi });
        if (cands.length >= 2) break;
      }
      if (cands.length === 0) { missing.push({ word: r.word, reason: "không có câu ví dụ Anh–Việt đạt chuẩn (4–12 từ, đúng từ/biến cách)" }); continue; }

      const examples = cands.map((c, k) => ({ id: `ex${k + 1}`, en: c.en, vi: c.vi, tag: null, audio_url: null, source: c.source }));
      const audio = inp.media ? await fetchAudio(dict?.audio_url ?? null, inp.media.store, inp.media.fetch) : ({ tts: "BROWSER", url: null, reason: "bỏ qua tải audio" } as const);
      const image = imageFromHint(r.visual_hint);

      // cloze: thử lần lượt từng ví dụ, ưu tiên FORM nếu đủ gia đình từ
      const pool = allWordMeta.filter((m) => m.pos === r.pos).sort((a, b) => (a.zone === l.zone ? 0 : 1) - (b.zone === l.zone ? 0 : 1) || a.word.localeCompare(b.word));
      let cloze = null;
      for (const ex of examples) { cloze = buildCloze(r, ex, pool, "FORM") ?? buildCloze(r, ex, pool, "VOCAB"); if (cloze) break; }

      const hasFam = Object.values(r.family).some(Boolean);
      const w: Word = {
        source: inp.wordlistSource,
        word_id, word: r.word, pos: r.pos, phonetic: dict?.phonetic ?? null, meaning_vi: r.meaning_vi,
        audio: audio.tts === "FILE" && dict?.audio_source ? { url: audio.url, tts: "FILE", source: dict.audio_source } : { url: null, tts: "BROWSER", source: null },
        image: image as Word["image"],
        examples,
        drills: { cloze, reply: buildReplyDrill(r) },
        word_family: hasFam ? r.family : null,
        distractor_ids: [],
        visualizable: image.kind !== "NONE",
      };
      enriched.set(r.word, w);
      cov.total++;
      if (w.phonetic) cov.phonetic++;
      if (w.examples.length >= 2) cov.examples2++;
      if (w.audio.tts === "FILE") cov.audioFile++; else cov.audioBrowser++;
      if (image.kind !== "NONE") cov.image++;
    }
  }

  const lessons: Lesson[] = [];
  const bank = grouped.lessons.flatMap((l) => l.rows.map((r, i) => ({ word_id: wordIdOf(l.lesson_id, i), pos: r.pos, zone: l.zone })));
  for (const l of grouped.lessons) {
    const words = l.rows.map((r) => enriched.get(r.word)).filter((w): w is Word => !!w);
    if (words.length !== 15) { missing.push({ word: `(bài ${l.lesson_id})`, reason: `bài chỉ dựng được ${words.length}/15 từ nên không ghi` }); continue; }
    for (const w of words) w.distractor_ids = computeDistractors({ word_id: w.word_id, pos: w.pos, zone: l.zone }, bank);
    lessons.push({ lesson_id: l.lesson_id, zone: l.zone, difficulty: l.difficulty, title_vi: `Bài ${l.lesson_id}`, title_en: `Lesson ${l.lesson_id}`, is_published: false, curation: { status: "DRAFT" }, words });
  }

  const issues = [...lessons.flatMap((l) => validateLesson(l, { zones: inp.zones, forbidDevFixture: inp.forbidDevFixture })), ...crossLessonDuplicates(lessons)];
  const warnings: string[] = [];
  if (cov.total && cov.audioBrowser / cov.total > 0.4) warnings.push(`Tỉ lệ audio giọng trình duyệt ${(100 * cov.audioBrowser / cov.total).toFixed(0)}% > 40% (chất lượng không đồng đều)`);
  if (inp.wordlistSource.license === DEV_FIXTURE_LICENSE) warnings.push("Danh sách từ là DEV-FIXTURE: không được publish ở production");
  return { lessons, map: grouped.map, missing, leftovers: grouped.leftovers.map((r) => r.word), coverage: cov, drills: drillReport(lessons.flatMap((l) => l.words)), issues, warnings };
}

export { hasErrors };
