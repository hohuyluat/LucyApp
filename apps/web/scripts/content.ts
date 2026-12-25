/* CLI nội dung (EPIC-02 + 8.2): build | load | qa | review | publish | unpublish | licenses | coverage */
import { execFileSync } from "node:child_process";
import { createReadStream, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { createGunzip } from "node:zlib";
import { dirname, join, resolve } from "node:path";
import {
  CachedFetcher, CsvDictionarySource, CsvSentenceSource, DictionaryApiSource, LocalMediaStore, TatoebaFileSource, buildContent, collectLicenses, hasErrors,
  assignZones, importWordlist, licensesToMarkdown, buildOpenRows, parseWiktLine, parseCsv, OPEN_WORD_SOURCE, CHECKED_WORD_SOURCE, OPEN_REJECTS, type OpenInput, type WiktEntry, parseCsvObjects, qaToHtml, type DictionarySource, type FetchLike, type LessonMap, type SentenceSource,
} from "@lucy/content";
import { LessonSchema, type Lesson } from "@lucy/schemas";
import { loadLessons, markReviewed, publishLesson, qaOne, unpublishLesson } from "../src/server/content";
import { listLessonRows } from "../src/server/content";
import { buildAndInsert, existingWords } from "../src/server/import";
import { TOPICS } from "../src/server/topics";
import { BANK_WORDS, WORLD } from "../src/server/world";
import { connect } from "./_env";

const ROOT = resolve(import.meta.dirname, "../../..");
const OUT = join(ROOT, "content/out");
const args = process.argv.slice(2);
const cmd = args[0];
const flag = (n: string) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : undefined; };
const has = (n: string) => args.includes(`--${n}`);
const rd = (p: string) => readFileSync(resolve(ROOT, p), "utf8");
const wr = (p: string, s: string) => { mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, s); };
const fetchLike: FetchLike = async (url, init) => {
  const r = await fetch(url, { method: init?.method ?? "GET", headers: { "user-agent": "lucy-content-builder/1.0" } });
  return { status: r.status, headers: { get: (n) => r.headers.get(n) }, text: () => r.text(), arrayBuffer: () => r.arrayBuffer() };
};

async function build() {
  const wl = resolve(ROOT, flag("wordlist") ?? "content/inputs/wordlist.csv");
  if (!existsSync(wl)) throw new Error(`Không thấy ${wl} (xem content/inputs/README.md)`);
  const zones: string[] = JSON.parse(rd("content/zones.json")).zones;
  const imp = importWordlist(readFileSync(wl, "utf8"), zones, 45);
  for (const e of imp.errors) console.error(`wordlist:${e.line}: ${e.message}`);
  console.log(`Từ hợp lệ: ${imp.rows.length}; lỗi: ${imp.errors.length}; theo vùng:`, imp.perZone);
  for (const w of imp.zoneWarnings) console.warn("⚠", w);
  if (imp.errors.length && !has("allow-errors")) { console.error("Dừng: sửa lỗi wordlist hoặc dùng --allow-errors"); process.exit(1); }

  const fetcher = new CachedFetcher(join(ROOT, "content/.cache"), fetchLike, 600);
  let dictionary: DictionarySource | null = null;
  if (existsSync(join(ROOT, "content/inputs/dict.csv"))) {
    dictionary = new CsvDictionarySource(parseCsvObjects(rd("content/inputs/dict.csv")).records.map((r) => r.data as never));
  } else if (!has("offline")) dictionary = new DictionaryApiSource(fetcher);

  const sentences: SentenceSource[] = [];
  const sc = join(ROOT, "content/inputs/sentences.csv");
  if (existsSync(sc)) sentences.push(new CsvSentenceSource(parseCsvObjects(rd("content/inputs/sentences.csv")).records.map((r) => r.data as never)));
  const ts = join(ROOT, "content/inputs/tatoeba.sentences.tsv"), tl = join(ROOT, "content/inputs/tatoeba.links.tsv");
  if (existsSync(ts) && existsSync(tl)) sentences.push(new TatoebaFileSource(readFileSync(ts, "utf8"), readFileSync(tl, "utf8")));
  if (!sentences.length) throw new Error("Chưa có nguồn câu ví dụ: đặt content/inputs/sentences.csv hoặc tatoeba.*.tsv");

  const mapPath = join(OUT, "lesson-map.json");
  const existingMap: LessonMap | undefined = existsSync(mapPath) ? JSON.parse(readFileSync(mapPath, "utf8")) : undefined;
  const r = await buildContent({
    rows: imp.rows, zones, dictionary, sentences, existingMap,
    wordlistSource: { type: "WORDLIST", license: flag("wordlist-license") ?? "own work", attribution: flag("wordlist-attribution") ?? "Lucy editorial team" },
    media: has("offline") ? null : { store: new LocalMediaStore(join(ROOT, "content/media")), fetch: fetchLike },
    forbidDevFixture: has("production"),
  });
  mkdirSync(OUT, { recursive: true });
  for (const l of r.lessons) wr(join(OUT, `${l.lesson_id}.json`), JSON.stringify(l, null, 2));
  wr(mapPath, JSON.stringify(r.map, null, 2));
  wr(join(OUT, "missing.json"), JSON.stringify(r.missing, null, 2));
  wr(join(OUT, "coverage.json"), JSON.stringify({ coverage: r.coverage, drills: r.drills, warnings: r.warnings, leftovers: r.leftovers }, null, 2));
  console.log(`✓ ${r.lessons.length} bài → ${OUT}`);
  console.log("Độ phủ:", r.coverage, "\nDrill:", r.drills);
  for (const w of r.warnings) console.warn("⚠", w);
  if (r.missing.length) console.warn(`⚠ ${r.missing.length} từ thiếu dữ liệu (xem content/out/missing.json) — KHÔNG được bịa`);
  if (r.leftovers.length) console.warn(`⚠ ${r.leftovers.length} từ chưa đủ nhóm 15: ${r.leftovers.join(", ")}`);
  if (hasErrors(r.issues)) { console.error(r.issues.filter((i) => i.level === "ERROR").slice(0, 20)); process.exit(1); }
}

const OPEN_DIR = join(ROOT, "content/.cache/open");
const OPEN_FILES: Record<string, string> = {
  "tsl.csv": "https://www.newgeneralservicelist.com/s/TSL_12_stats.csv",
  "ngsl.csv": "https://www.newgeneralservicelist.com/s/NGSL_12_stats.csv",
  "viwiktionary.jsonl.gz": "https://kaikki.org/viwiktionary/raw-wiktextract-data.jsonl.gz",
  "eng_sentences.tsv.bz2": "https://downloads.tatoeba.org/exports/per_language/eng/eng_sentences.tsv.bz2",
  "vie_sentences.tsv.bz2": "https://downloads.tatoeba.org/exports/per_language/vie/vie_sentences.tsv.bz2",
  "eng-vie_links.tsv.bz2": "https://downloads.tatoeba.org/exports/per_language/eng/eng-vie_links.tsv.bz2",
};

/** Tải nguồn mở (một lần, có cache) và chọn các từ dựng được bài. */
async function loadOpen(existing: ReadonlySet<string>, o: Pick<OpenInput, "limit" | "minEvidence" | "translations" | "rejects" | "ipa"> = {}) {
  mkdirSync(OPEN_DIR, { recursive: true });
  for (const [name, url] of Object.entries(OPEN_FILES)) {
    const to = join(OPEN_DIR, name);
    if (existsSync(to)) continue;
    console.log(`↓ ${url}`);
    const r = await fetchLike(url);
    if (r.status !== 200) throw new Error(`Tải thất bại (${r.status}): ${url}`);
    writeFileSync(`${to}.part`, new Uint8Array(await r.arrayBuffer()));
    renameSync(`${to}.part`, to);
  }
  const list = (name: string) => parseCsv(readFileSync(join(OPEN_DIR, name), "utf8")).slice(1).map((r) => (r[0] ?? "").trim().toLowerCase()).filter(Boolean);
  const tsl = list("tsl.csv"), ngsl = list("ngsl.csv");
  const want = new Set([...tsl, ...ngsl]);
  const entries = new Map<string, WiktEntry[]>();
  console.log("Đọc từ điển…");
  for await (const line of createInterface({ input: createReadStream(join(OPEN_DIR, "viwiktionary.jsonl.gz")).pipe(createGunzip()), crlfDelay: Infinity })) {
    const hit = parseWiktLine(line, want);
    if (hit) entries.set(hit.word, [...(entries.get(hit.word) ?? []), hit.entry]);
  }
  console.log("Đọc câu ví dụ…");
  const bz = (name: string) => execFileSync("bzip2", ["-dc", join(OPEN_DIR, name)], { maxBuffer: 1024 * 1024 * 1024 }).toString("utf8");
  const links = bz("eng-vie_links.tsv.bz2"), eng = bz("eng_sentences.tsv.bz2").split("\n");
  const linked = new Set(links.split("\n").flatMap((l) => l.trim().split("\t").slice(0, 2)));
  const sentencesTsv = [eng, bz("vie_sentences.tsv.bz2").split("\n")].flatMap((f) => f.filter((l) => linked.has(l.slice(0, l.indexOf("\t"))))).join("\n");
  const open = buildOpenRows({ tsl, ngsl, entries, sentencesTsv, linksTsv: links, existing, ...o });
  console.log(`Từ dùng được: ${open.rows.length}; bỏ qua:`, open.skipped);
  return { open, eng };
}

/** Dựng bài TOEIC từ nguồn mở và nạp dạng BẢN NHÁP. */
async function importOpen(database: Awaited<ReturnType<typeof connect>>) {
  // bản dịch tiếng Việt trong Wiktionary tiếng Anh, đã cô đọng bởi `exam:build`
  const file = join(ROOT, "content/.cache/exam/enwikt.jsonl");
  if (!existsSync(file)) throw new Error("Chưa có content/.cache/exam/enwikt.jsonl: chạy `pnpm --filter web exam:build --no-photos` trước");
  const wikt = readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as { w: string; ipa: string | null; vi: [string, string, string][] });
  // từ của thế giới sống đã học được trong phòng → bài học dạy từ khác
  const { open } = await loadOpen(new Set([...(await existingWords(database)), ...BANK_WORDS.map((w) => w.word), ...NOT_FOR_LESSONS]), {
    limit: Number(flag("limit")) || undefined, rejects: OPEN_REJECTS,
    translations: new Map(wikt.map((r) => [r.w, r.vi.map(([pos, , vi]) => ({ pos, vi }))])), ipa: new Map(wikt.flatMap((r) => (r.ipa ? [[r.w, r.ipa] as const] : []))),
  });
  const built = await buildAndInsert(database, "cli", { rows: open.rows, sentences: [open.sentences], dictionary: open.dictionary, wordlistSource: CHECKED_WORD_SOURCE }, has("dry-run"));
  if (has("dry-run")) wr(join(OUT, "import-open.txt"), built.lessons.map((l) => `${l.lesson_id} khó ${l.difficulty}\n${l.words.map((w) => `  ${w.word} (${w.pos}) = ${w.meaning_vi} | ${w.phonetic ?? "-"} | ${w.examples.map((x) => `${x.en} → ${x.vi}`).join(" / ")}`).join("\n")}`).join("\n"));
  report(built);
}
/** Từ không hợp với người học mọi lứa tuổi. */
const NOT_FOR_LESSONS = ["terrorist", "murder", "breast", "bomb", "abuse", "slave", "suicide", "kill", "weapon", "gun"];
/** Hợp thống kê nhưng không hợp để dạy, hoặc nghĩa phổ biến nhất trong câu dịch lệch khỏi nghĩa của vùng (bank = bờ…). */
const NOT_FOR_ZONES = ["terrorist", "attack", "cancer", "die", "breast", "soul", "bank", "patient", "content", "strike", "polish", "race", "treat"];
/** Dựng bài cho từng vùng (khách sạn, sân bay…): xếp từ vào vùng theo mức độ đi cùng từ của vùng đó trong kho câu Tatoeba. Nạp dạng BẢN NHÁP. */
async function importZones(database: Awaited<ReturnType<typeof connect>>) {
  // từ của thế giới sống đã học được trong phòng → bài học dạy từ khác
  const { open, eng } = await loadOpen(new Set([...(await existingWords(database)), ...BANK_WORDS.map((w) => w.word), ...NOT_FOR_ZONES]), { minEvidence: 3 });
  const seeds = Object.fromEntries(Object.entries(TOPICS).map(([z, t]) => [z, [...t.words.map((w) => w.word), ...(WORLD.places[z] ?? [])]]));
  const picked = assignZones(open.rows, seeds, eng.map((l) => l.slice(l.lastIndexOf("\t") + 1)), { perZone: 15 * (Number(flag("lessons")) || 2) });
  for (const [z, rows] of picked) console.log(`${z} (${rows.length}): ${rows.map((r) => `${r.word}=${r.meaning_vi}`).join(", ")}`);
  report(await buildAndInsert(database, "cli", { rows: [...picked.values()].flat(), sentences: [open.sentences], dictionary: open.dictionary, wordlistSource: OPEN_WORD_SOURCE }, has("dry-run")));
}
const report = (built: Awaited<ReturnType<typeof buildAndInsert>>) => console.log(`✓ ${built.lessons.length} bài (${built.lessons.length * 15} từ) ${has("dry-run") ? "— chạy thử, chưa ghi" : "đã nạp dạng BẢN NHÁP: duyệt ở /admin/lessons"}; ${built.leftovers.length} từ lẻ`);

const readOut = (): Lesson[] => {
  const dir = OUT;
  if (!existsSync(dir)) throw new Error("Chưa build: chạy `content build` trước");
  const files = (require("node:fs") as typeof import("node:fs")).readdirSync(dir).filter((f: string) => /^L\d+\.json$/.test(f)).sort();
  return files.map((f: string) => LessonSchema.parse(JSON.parse(readFileSync(join(dir, f), "utf8"))));
};

async function main() {
  if (cmd === "build") return build();
  if (cmd === "translate-export" || cmd === "translate-import") {
    // bản dịch bài báo do người dịch: xuất CSV → người dịch điền cột vi + translator → nhập lại
    const { exportCsv, importRows, TRANSLATIONS } = await import("../src/server/translate"), file = resolve(ROOT, args[1] && !args[1].startsWith("--") ? args[1] : "content/inputs/article-vi.csv");
    if (cmd === "translate-export") { if (existsSync(file) && !has("force")) throw new Error(`Đã có ${file}: thêm --force nếu muốn ghi đè`); wr(file, exportCsv(TRANSLATIONS)); return console.log(`✓ ${file}`); }
    const { done, errors } = importRows(parseCsvObjects(readFileSync(file, "utf8")).records.map((r) => r.data));
    if (errors.length) throw new Error(errors.join("\n"));
    wr(resolve(import.meta.dirname, "../src/content/article-vi.json"), JSON.stringify(done, null, 2) + "\n");
    return console.log(`✓ ${Object.keys(done).length} bài có bản dịch; build lại để dùng`);
  }
  const database = await connect();
  try {
    const { initDatabase } = await import("../src/server/indexes");
    await initDatabase(database);
    if (cmd === "import-open") {
      await importOpen(database);
    } else if (cmd === "import-zones") {
      await importZones(database);
    } else if (cmd === "load") {
      const r = await loadLessons(database, readOut(), { force: has("force") });
      console.log(`✓ thêm ${r.inserted}, cập nhật ${r.updated}; bỏ qua (đã publish): ${r.skipped.join(", ") || "—"}`);
    } else if (cmd === "qa") {
      const rows = [] as Awaited<ReturnType<typeof qaOne>>[];
      const ids = args[1] && !args[1].startsWith("--") ? [args[1]] : (await database.c.lessons.find({}, { projection: { lesson_id: 1 } }).sort({ lesson_id: 1 }).toArray()).map((l) => l.lesson_id);
      for (const id of ids) rows.push(await qaOne(database, id, has("no-http") ? undefined : fetchLike));
      wr(join(OUT, "qa.json"), JSON.stringify(rows, null, 2));
      wr(join(OUT, "qa.html"), qaToHtml(rows));
      const c = (s: string) => rows.filter((r) => r.status === s).length;
      console.log(`QA ${rows.length} bài: PASS ${c("PASS")} · WARN ${c("WARN")} · FAIL ${c("FAIL")} → content/out/qa.html`);
      if (c("FAIL")) process.exit(1);
    } else if (cmd === "review") {
      const id = args[1]!;
      const items = ["meaning", "pos", "examples", "cloze", "image", "audio", "license"];
      if (!has("all-ok")) throw new Error(`Cần đã rà đủ checklist [${items.join(", ")}] rồi chạy lại với --all-ok`);
      await markReviewed(database, "cli", id, Object.fromEntries(items.map((k) => [k, true])));
      console.log(`✓ ${id} đã duyệt`);
    } else if (cmd === "publish") {
      const qa = await publishLesson(database, "cli", args[1]!, { reason: flag("reason") });
      console.log(`✓ publish ${args[1]} (QA ${qa.status})`);
    } else if (cmd === "publish-drafts") {
      // phát hành mọi bản nháp dựng từ nguồn mở theo quyết định của chủ sản phẩm; curation vẫn là DRAFT (không giả là đã có người duyệt)
      const reason = flag("reason");
      if (!has("skip-review") || !reason?.trim()) throw new Error('Cần --skip-review và --reason "ai quyết định, vì sao"');
      const ids = (await database.c.lessons.find({ lesson_id: /^L\d+$/, is_published: false }, { projection: { lesson_id: 1 } }).sort({ lesson_id: 1 }).toArray()).map((l) => l.lesson_id);
      const failed: string[] = [];
      for (const id of ids) await publishLesson(database, "cli", id, { reason, skipReview: true }).catch((e: Error) => failed.push(`${id}: ${e.message}`));
      const words = (await database.c.lessons.distinct("words.word", { is_published: true })).length;
      console.log(`✓ phát hành ${ids.length - failed.length}/${ids.length} bài; ${words} từ khác nhau trong các bài đang mở`);
      for (const f of failed) console.error(`✗ ${f}`);
    } else if (cmd === "unpublish") {
      await unpublishLesson(database, "cli", args[1]!);
      console.log(`✓ unpublish ${args[1]}`);
    } else if (cmd === "list") {
      console.table(await listLessonRows(database));
    } else if (cmd === "licenses") {
      const lessons = await database.c.lessons.find({ is_published: has("all") ? { $in: [true, false] } : true }).toArray();
      const md = licensesToMarkdown(collectLicenses(lessons));
      wr(join(ROOT, "docs/content-sources.md"), md);
      console.log(`✓ docs/content-sources.md (${lessons.length} bài)`);
    } else {
      console.log("Dùng: content <build|import-open|import-zones|load|qa|review|publish|publish-drafts|unpublish|list|licenses|translate-export|translate-import> [id|file] [--flags]\nXem content/inputs/README.md");
    }
  } finally {
    await database.client.close();
  }
}
main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
