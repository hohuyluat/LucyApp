/** Nhập từ vựng (US-8.9): dùng chung cho file admin tải lên và nguồn mở. Bài nhập vào luôn là BẢN NHÁP. */
import type { ObjectId } from "mongodb";
import { buildContent, CsvSentenceSource, importWordlist, selectExamples, toCsv, OPEN_ZONE, type BuildInput, type LessonMap, type WordRow } from "@lucy/content";
import type { Lesson } from "@lucy/schemas";
import type { Database } from "./db";
import { getConfig, invalidateConfig } from "./config";
import { AppError } from "./errors";
import { auditLog } from "./audit";

type Actor = ObjectId | "cli";
export const IMPORT_COLUMNS = ["word", "pos", "meaning_vi", "zone", "difficulty", "example_en", "example_vi", "example2_en", "example2_vi", "phonetic", "visual_hint"] as const;
export const IMPORT_MAX_ROWS = 600;
const PER_LESSON = 15;
const ZONE_NAMES: Record<string, string> = { [OPEN_ZONE]: "Từ vựng TOEIC" };

/** Từ (chữ thường) đã có trong bất kỳ bài nào — không nhập trùng. */
export async function existingWords(database: Database): Promise<Set<string>> {
  const words = (await database.c.lessons.distinct("words.word")) as string[];
  return new Set(words.map((w) => w.toLowerCase()));
}

/** Thêm vùng "Từ vựng TOEIC" (mở từ level 1) nếu cấu hình chưa có. */
async function ensureZone(database: Database, actor: Actor, zoneId: string): Promise<void> {
  const cfg = await getConfig(database);
  if (cfg.zones.some((z) => z.zone_id === zoneId) || !ZONE_NAMES[zoneId]) return;
  const zones = [...cfg.zones, { zone_id: zoneId, name_vi: ZONE_NAMES[zoneId]!, min_level: 1 }];
  await database.c.app_config.updateOne({ _id: "zones" as never }, { $set: { values: zones } }, { upsert: true });
  invalidateConfig(database);
  await auditLog(database, { admin_id: actor, action: "config.zones", target: zoneId });
}

/** Dựng bài từ các dòng đã kiểm tra, đánh số tiếp theo kho hiện có, ghi bản nháp (trừ khi `dryRun`). */
export async function buildAndInsert(database: Database, actor: Actor, input: Pick<BuildInput, "rows" | "sentences" | "dictionary" | "wordlistSource">, dryRun = false) {
  const cfg = await getConfig(database);
  const zones = [...new Set([...cfg.zones.map((z) => z.zone_id), OPEN_ZONE])];
  // chỉ cần số bài lớn nhất để không trùng id: từ cũ đã bị loại khỏi `rows` nên bài cũ không bị dựng lại
  const existingMap: LessonMap = { lessons: {} };
  for (const l of await database.c.lessons.find({ lesson_id: /^L\d+$/ }, { projection: { lesson_id: 1, zone: 1, difficulty: 1, "words.word": 1 } }).toArray()) {
    existingMap.lessons[l.lesson_id] = { zone: l.zone, difficulty: l.difficulty, words: l.words.map((w) => w.word) };
  }
  const built = await buildContent({ ...input, zones, existingMap, media: null });
  const names = new Map(cfg.zones.map((z) => [z.zone_id, z.name_vi]));
  const lessons: Lesson[] = built.lessons.map((l) => {
    const n = Number(l.lesson_id.slice(1));
    return { ...l, title_vi: `${names.get(l.zone) ?? ZONE_NAMES[l.zone] ?? l.zone} ${n}`, title_en: `${l.zone} ${n}` };
  });
  if (!dryRun && lessons.length) {
    for (const z of new Set(lessons.map((l) => l.zone))) await ensureZone(database, actor, z);
    // insert (không upsert): hai lần nhập đồng thời trùng id sẽ báo lỗi thay vì ghi đè
    await database.c.lessons.insertMany(lessons.map((l) => ({ ...l }))).catch((e: { code?: number }) => {
      if (e.code === 11000) throw new AppError("CONFLICT", "Có lần nhập khác đang chạy, hãy thử lại");
      throw e;
    });
    await database.c.word_bank.bulkWrite(lessons.flatMap((l) => l.words.map((w) => ({ updateOne: { filter: { word_id: w.word_id }, update: { $set: { ...w, lesson_id: l.lesson_id, zone: l.zone } }, upsert: true } }))));
    await auditLog(database, { admin_id: actor, action: "content.import", target: `${lessons.length} bài`, diff: { source: input.wordlistSource, ids: [lessons[0]!.lesson_id, lessons.at(-1)!.lesson_id] } });
  }
  const used = new Set(lessons.flatMap((l) => l.words.map((w) => w.word)));
  return { lessons, missing: built.missing, leftovers: input.rows.filter((r) => !used.has(r.word)) };
}

export interface ImportInput { rows: Record<string, string>[]; license: string; attribution: string; dry_run: boolean }
export interface ImportReport {
  dry_run: boolean;
  total_rows: number;
  lessons: { lesson_id: string; zone: string; difficulty: number }[];
  words_added: number;
  errors: { line: number; message: string }[];
  duplicates: string[];
  /** từ hợp lệ nhưng chưa đủ 15 từ cùng vùng để thành bài */
  leftovers: Record<string, string[]>;
}

/** Nhập file của admin: báo lỗi từng dòng, bỏ từ đã có, gom 15 từ cùng vùng thành một bài. */
export async function importWords(database: Database, actor: Actor, input: ImportInput): Promise<ImportReport> {
  const license = input.license.trim(), attribution = input.attribution.trim();
  if (!license || !attribution) throw new AppError("VALIDATION", "Cần ghi giấy phép và người/nguồn được ghi công");
  if (!input.rows.length) throw new AppError("VALIDATION", "File không có dòng dữ liệu nào");
  if (input.rows.length > IMPORT_MAX_ROWS) throw new AppError("VALIDATION", `Mỗi lần tối đa ${IMPORT_MAX_ROWS} dòng`);
  const missingCols = ["word", "pos", "meaning_vi", "zone", "difficulty", "example_en", "example_vi"].filter((c) => !(c in input.rows[0]!));
  if (missingCols.length) throw new AppError("VALIDATION", `Thiếu cột: ${missingCols.join(", ")} (hãy dùng file mẫu)`);

  const cfg = await getConfig(database);
  const zones = [...new Set([...cfg.zones.map((z) => z.zone_id), OPEN_ZONE])];
  const clean = input.rows.map((r) => Object.fromEntries(IMPORT_COLUMNS.map((c) => [c, String(r[c] ?? "").trim()])) as Record<(typeof IMPORT_COLUMNS)[number], string>);
  const parsed = importWordlist(toCsv([[...IMPORT_COLUMNS], ...clean.map((r) => IMPORT_COLUMNS.map((c) => (c === "pos" ? r[c].toLowerCase() : c === "zone" ? r[c].toUpperCase() : r[c])))]), zones, 0);
  const errors = [...parsed.errors];
  const have = await existingWords(database);
  const duplicates: string[] = [];
  const sentences: { word: string; en: string; vi: string; license: string; attribution: string }[] = [];
  const phonetics = new Map<string, string>();
  const rows: WordRow[] = [];
  for (const row of parsed.rows) {
    if (have.has(row.word)) { duplicates.push(row.word); continue; }
    const r = clean[row.line - 2]!;
    const mine = ([[r.example_en, r.example_vi], [r.example2_en, r.example2_vi]] as const).filter(([en, vi]) => en && vi).map(([en, vi]) => ({ word: row.word, en, vi, license, attribution }));
    const ok = selectExamples(mine.map((m, i) => ({ id: String(i), en: m.en, vi: m.vi, source: { type: "CSV", license, attribution } })), row.word, row.pos);
    if (!ok.length) { errors.push({ line: row.line, message: `"${row.word}": cần ít nhất 1 câu ví dụ 4–12 từ có chứa từ này, kèm bản dịch` }); continue; }
    sentences.push(...mine);
    if (r.phonetic) phonetics.set(row.word, r.phonetic);
    rows.push(row);
  }

  // cùng vùng thì gom chung; mỗi nhóm 15 từ lấy độ khó ở giữa
  const grouped: WordRow[] = [];
  for (const zone of new Set(rows.map((r) => r.zone))) {
    const inZone = rows.filter((r) => r.zone === zone).sort((a, b) => a.difficulty - b.difficulty);
    for (let i = 0; i < inZone.length; i += PER_LESSON) {
      const chunk = inZone.slice(i, i + PER_LESSON);
      const difficulty = chunk[Math.floor(chunk.length / 2)]!.difficulty;
      grouped.push(...chunk.map((c) => ({ ...c, difficulty })));
    }
  }

  const built = await buildAndInsert(database, actor, {
    rows: grouped,
    sentences: [new CsvSentenceSource(sentences)],
    dictionary: { name: "upload", lookup: async (w) => (phonetics.has(w) ? { phonetic: phonetics.get(w)!, audio_url: null, definition_en: null, source: { type: "CSV", license, attribution }, audio_source: null } : null) },
    wordlistSource: { type: "UPLOAD", license, attribution },
  }, input.dry_run);

  const leftovers: Record<string, string[]> = {};
  for (const r of built.leftovers) (leftovers[r.zone] ??= []).push(r.word);
  return {
    dry_run: input.dry_run, total_rows: input.rows.length,
    lessons: built.lessons.map((l) => ({ lesson_id: l.lesson_id, zone: l.zone, difficulty: l.difficulty })),
    words_added: built.lessons.length * PER_LESSON,
    errors: errors.sort((a, b) => a.line - b.line), duplicates, leftovers,
  };
}
