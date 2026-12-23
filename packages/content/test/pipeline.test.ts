import { describe, expect, it } from "vitest";
import { DEV_FIXTURE_LICENSE, type Lesson } from "@lucy/schemas";
import { buildContent, checkMediaUrls, collectLicenses, computeDistractors, crossLessonDuplicates, groupLessons, hasErrors, licensesToMarkdown, qaLesson, qaToHtml, statusOf, validateLesson, wordIdOf, type FetchLike, type WordRow } from "../src";
import { buildDevFixtureLessons } from "@lucy/schemas";
import { ZONES, dictSource, rows, sentenceSource, wordlistSource } from "./fixtures";

const input = { rows, zones: ZONES, dictionary: dictSource, sentences: [sentenceSource], wordlistSource };

describe("groupLessons (US-2.6)", () => {
  it("15 words per lesson by zone+difficulty, stable ids, mixes pos, reports leftovers", () => {
    const g = groupLessons(rows);
    expect(g.lessons.map((l) => l.lesson_id)).toEqual(["L001", "L002"]);
    expect(g.lessons.every((l) => l.rows.length === 15)).toBe(true);
    expect(new Set(g.lessons[0]!.rows.map((r) => r.pos)).size).toBeGreaterThanOrEqual(3);
    const extra = groupLessons([...rows, { ...rows[0]!, word: "extra1", zone: "AIRPORT" }]);
    expect(extra.leftovers.map((r) => r.word)).toEqual(["extra1"]);
  });
  it("running twice gives identical output; existing lessons never change; new words go to new lessons", () => {
    const a = groupLessons(rows);
    const b = groupLessons(rows, a.map);
    expect(b.map).toEqual(a.map);
    const more = Array.from({ length: 15 }, (_, i) => ({ ...rows[0]!, word: `airport${i}`, zone: "AIRPORT" })) as WordRow[];
    const c = groupLessons([...rows, ...more], a.map);
    expect(c.lessons.map((l) => l.lesson_id)).toEqual(["L001", "L002", "L003"]);
    expect(c.map.lessons.L001).toEqual(a.map.lessons.L001);
  });
  it("word_id format and distractors (≥ 6, same pos, prefer same zone)", () => {
    expect(wordIdOf("L012", 0)).toBe("L012_w01");
    const all = rows.map((r, i) => ({ word_id: `W${i}`, pos: r.pos, zone: r.zone }));
    const d = computeDistractors(all[0]!, all);
    expect(d).toHaveLength(6);
    expect(d.every((id) => all.find((a) => a.word_id === id)!.pos === all[0]!.pos)).toBe(true);
    expect(d.every((id) => all.find((a) => a.word_id === id)!.zone === all[0]!.zone)).toBe(true);
  });
});

describe("buildContent end-to-end (US-2.3/2.6/2.11)", () => {
  it("builds valid lessons, deterministic, with coverage + drill report", async () => {
    const a = await buildContent(input);
    const b = await buildContent(input);
    expect(JSON.stringify(a.lessons)).toBe(JSON.stringify(b.lessons));
    expect(a.lessons).toHaveLength(2);
    expect(a.missing).toEqual([]);
    expect(hasErrors(a.issues)).toBe(false);
    expect(a.coverage).toMatchObject({ total: 30, phonetic: 30, audioBrowser: 30 });
    expect(a.drills.cloze).toBeGreaterThan(10);
    expect(a.drills.blocks).toBe(30);
    expect(a.drills.reply).toBeGreaterThan(5);
    expect(a.warnings.some((w) => /> 40%/.test(w))).toBe(true);
    for (const l of a.lessons) for (const w of l.words) expect(w.distractor_ids.length).toBeGreaterThanOrEqual(3);
  });
  it("words without usable sentences go to `missing` (never invented) and their lesson is not written", async () => {
    const r = await buildContent({ ...input, sentences: [] });
    expect(r.lessons).toHaveLength(0);
    expect(r.missing.length).toBeGreaterThanOrEqual(30);
    expect(r.missing[0]!.reason).toMatch(/câu ví dụ/);
  });
  it("DEV-FIXTURE wordlist is flagged; forbidDevFixture turns example licences into errors", async () => {
    const devSentences = buildDevFixtureLessons().flatMap((l) => l.words.flatMap((w) => w.examples.map((e) => ({ word: w.word, en: e.en, vi: e.vi, license: DEV_FIXTURE_LICENSE, attribution: "dev" }))));
    const { CsvSentenceSource } = await import("../src");
    const r = await buildContent({ ...input, sentences: [new CsvSentenceSource(devSentences)], wordlistSource: { ...wordlistSource, license: DEV_FIXTURE_LICENSE }, forbidDevFixture: true });
    expect(r.warnings.some((w) => /DEV-FIXTURE/.test(w))).toBe(true);
    expect(r.issues.some((i) => i.rule === "license.dev_fixture")).toBe(true);
  });
});

describe("validator (US-2.1): one failing case per rule", () => {
  const base = (): Lesson => ({ ...(buildDevFixtureLessons()[0]!), is_published: false });
  const opts = { zones: ZONES };
  const rules = (l: Lesson, o = opts) => validateLesson(l, o).filter((i) => i.level === "ERROR").map((i) => i.rule);
  const mut = (f: (l: Lesson) => void) => { const l = structuredClone(base()); f(l); return l; };

  it("valid fixture lesson passes with no errors", () => expect(rules(base())).toEqual([]));
  it.each([
    ["lesson.word_count", (l: Lesson) => { l.words.pop(); }],
    ["lesson.difficulty", (l: Lesson) => { l.difficulty = 9; }],
    ["lesson.zone", (l: Lesson) => { l.zone = "MARS"; }],
    ["word.id_unique", (l: Lesson) => { l.words[1]!.word_id = l.words[0]!.word_id; }],
    ["word.duplicate_in_lesson", (l: Lesson) => { l.words[1]!.word = l.words[0]!.word; }],
    ["word.meaning_vi", (l: Lesson) => { l.words[0]!.meaning_vi = " "; }],
    ["word.examples", (l: Lesson) => { l.words[0]!.examples = []; }],
    ["example.vi", (l: Lesson) => { l.words[0]!.examples[0]!.vi = ""; }],
    ["example.length", (l: Lesson) => { l.words[0]!.examples[0]!.en = "Too short"; }],
    ["license.example", (l: Lesson) => { l.words[0]!.examples[0]!.source.license = ""; }],
    ["audio.url", (l: Lesson) => { l.words[0]!.audio = { url: null, tts: "FILE", source: null }; }],
    ["license.audio", (l: Lesson) => { l.words[0]!.audio = { url: "/a.mp3", tts: "FILE", source: null }; }],
    ["license.image", (l: Lesson) => { l.words[0]!.image = { kind: "PHOTO", url: "https://x.y/z.webp", source: { type: "P", license: "", attribution: "" } }; }],
    ["cloze.blank", (l: Lesson) => { l.words[0]!.drills.cloze!.sentence = "no blank here at all"; }],
    ["cloze.distractors", (l: Lesson) => { l.words[0]!.drills.cloze!.options.distractors = ["a", "a", "b"]; }],
    ["cloze.answer_in_distractors", (l: Lesson) => { const c = l.words[0]!.drills.cloze!; c.options.distractors = [c.answer, "x", "y"]; }],
    ["cloze.example_ref", (l: Lesson) => { l.words[0]!.drills.cloze!.example_id = "nope"; }],
    ["cloze.form_family", (l: Lesson) => { l.words[0]!.drills.cloze!.options.kind = "FORM"; }],
    ["cloze.ambiguous", (l: Lesson) => { const w = l.words[0]!; w.drills.cloze!.options.distractors = [w.word, "x", "y"]; }],
    ["reply.distractors", (l: Lesson) => { l.words[0]!.drills.reply = { question: "q?", correct: "a", distractors: ["b"] }; }],
    ["reply.correct_in_distractors", (l: Lesson) => { l.words[0]!.drills.reply = { question: "q?", correct: "a", distractors: ["a", "b"] }; }],
    ["video.length", (l: Lesson) => { l.words[0]!.video_clip = { youtube_id: "abcdefghijk", start_sec: 0, end_sec: 20, subtitle_en: "x", health: { status: "UNCHECKED" } }; }],
    ["video.subtitle", (l: Lesson) => { l.words[0]!.video_clip = { youtube_id: "abcdefghijk", start_sec: 0, end_sec: 7, subtitle_en: " ", health: { status: "UNCHECKED" } }; }],
  ])("%s", (rule, f) => {
    expect(rules(mut(f as (l: Lesson) => void))).toContain(rule);
  });
  it("warnings: missing phonetic, <2 examples; FAIL/WARN/PASS status", () => {
    const l = mut(() => {});
    const w = validateLesson(l, opts);
    expect(w.some((i) => i.rule === "word.phonetic")).toBe(true);
    expect(w.some((i) => i.rule === "word.examples_count")).toBe(true);
    expect(statusOf([])).toBe("PASS");
    expect(statusOf(w)).toBe("WARN");
    expect(statusOf([{ level: "ERROR", rule: "x", message: "" }])).toBe("FAIL");
  });
  it("cross-lesson duplicate words warn", () => {
    const [a, b] = buildDevFixtureLessons();
    b!.words[0]!.word = a!.words[0]!.word;
    expect(crossLessonDuplicates([a!, b!]).map((i) => i.rule)).toEqual(["word.duplicate_across_lessons"]);
  });
  it("optional parts (video, reply, word_family, image NONE) are accepted", () => {
    const l = mut((x) => { x.words[0]!.image = { kind: "NONE" }; x.words[0]!.video_clip = null; x.words[0]!.drills.reply = null; x.words[0]!.word_family = null; });
    expect(rules(l)).toEqual([]);
  });
});

describe("QA / media HEAD / licences (US-2.7, 2.12)", () => {
  const lesson = () => { const l = buildDevFixtureLessons()[0]!; l.words[0]!.audio = { url: "/media/a.mp3", tts: "FILE", source: { type: "D", license: "CC", attribution: "x" } }; l.words[1]!.image = { kind: "PHOTO", url: "https://img/x.webp", source: { type: "P", license: "CC0", attribution: "p" } }; return l; };
  const mk = (map: Record<string, { status: number; type: string }>): FetchLike => async (url) => {
    const r = map[url];
    if (!r) throw new Error("unreachable");
    return { status: r.status, headers: { get: () => r.type }, text: async () => "", arrayBuffer: async () => new ArrayBuffer(0) };
  };
  it("flags dead links and wrong content-types, accepts good ones", async () => {
    const ok = await checkMediaUrls(lesson(), mk({ "http://h/media/a.mp3": { status: 200, type: "audio/mpeg" }, "https://img/x.webp": { status: 200, type: "image/webp" } }), "http://h");
    expect(ok).toEqual([]);
    const bad = await checkMediaUrls(lesson(), mk({ "http://h/media/a.mp3": { status: 404, type: "text/html" }, "https://img/x.webp": { status: 200, type: "text/html" } }), "http://h");
    expect(bad.map((i) => i.rule)).toEqual(["media.audio", "media.image"]);
    const dead = await checkMediaUrls(lesson(), mk({}), "http://h");
    expect(dead).toHaveLength(2);
  });
  it("qaLesson combines validator + HEAD and html report escapes", async () => {
    const l = lesson();
    const q = await qaLesson(l, { zones: ZONES, fetch: mk({ "http://h/media/a.mp3": { status: 404, type: "x" }, "https://img/x.webp": { status: 200, type: "image/png" } }), baseUrl: "http://h" });
    expect(q.status).toBe("FAIL");
    expect(q.stats).toMatchObject({ words: 15 });
    const html = qaToHtml([{ ...q, issues: [{ level: "ERROR", rule: "r", message: "<script>" }] }]);
    expect(html).toContain("&lt;script&gt;");
    expect((await qaLesson(buildDevFixtureLessons()[0]!, { zones: ZONES })).status).toBe("WARN");
  });
  it("collects licences from real data and renders markdown", () => {
    const rowsL = collectLicenses([lesson()]);
    expect(rowsL.find((r) => r.type === "P")).toMatchObject({ license: "CC0", count: 1 });
    expect(rowsL.find((r) => r.type === "DEV_FIXTURE")!.count).toBe(15);
    const md = licensesToMarkdown(rowsL, new Date("2026-12-04"));
    expect(md).toContain("# Nguồn dữ liệu & giấy phép");
    expect(md).toContain("| P | CC0 | p | 1 |");
    expect(md).toContain("Checklist rà soát");
  });
});
