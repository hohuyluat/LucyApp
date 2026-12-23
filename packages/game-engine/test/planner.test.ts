import { describe, expect, it } from "vitest";
import type { Word } from "@lucy/schemas";
import { buildStagePlan, canonicalMatch, gradeStage, mulberry32, newSeed, randInt, reviewForStage, shuffle, shuffleTokens, tokenizeSentence, weightedPick } from "../src";
import { bank, lesson, reviewWords } from "./fixtures";

const plan = (seed: number, stageIdx: number, review: readonly Word[] = []) =>
  buildStagePlan({ lesson, reviewWords: review, bank, seed, stageIdx, reviewCapSession: 5 });

describe("prng", () => {
  it("is deterministic and in [0,1)", () => {
    const a = mulberry32(5), b = mulberry32(5);
    for (let i = 0; i < 100; i++) {
      const x = a();
      expect(x).toBe(b());
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });
  it("shuffle keeps elements, does not mutate", () => {
    const src = [1, 2, 3, 4, 5, 6];
    const out = shuffle(src, mulberry32(3));
    expect([...out].sort()).toEqual(src);
    expect(src).toEqual([1, 2, 3, 4, 5, 6]);
  });
  it("randInt stays in range; weightedPick edge cases", () => {
    const r = mulberry32(9);
    for (let i = 0; i < 200; i++) expect(randInt(r, 4)).toBeLessThan(4);
    expect(weightedPick([], r)).toBeUndefined();
    expect(weightedPick([{ item: "a", weight: 0 }, { item: "b", weight: 0 }], r)).toMatch(/[ab]/);
    expect(weightedPick([{ item: "a", weight: 0 }, { item: "b", weight: 5 }], r)).toBe("b");
  });
  it("newSeed returns uint32", () => {
    const s = newSeed();
    expect(Number.isInteger(s)).toBe(true);
    expect(s).toBeGreaterThanOrEqual(0);
  });
});

describe("buildStagePlan", () => {
  it("same input -> same output across 1000 seeds, 6 questions per stage (5 từ + câu Nối cặp), no throw", () => {
    for (let seed = 1; seed <= 1000; seed++) {
      for (const stage of [0, 1, 2]) {
        const a = plan(seed * 31, stage);
        const b = plan(seed * 31, stage);
        expect(a).toEqual(b);
        expect(a).toHaveLength(6);
        expect(a[a.length - 1]!.type).toBe("MATCH");
      }
    }
  });
  it("qid format and stage word slices", () => {
    const p = plan(7, 1);
    for (const q of p) {
      expect(q.qid).toBe(`1:${q.word_id}:${q.type}`);
      expect(lesson.words.slice(5, 10).map((w) => w.word_id)).toContain(q.word_id);
    }
    expect(new Set(p.map((q) => q.word_id)).size).toBe(5);
    // mỗi từ của chặng đúng một câu riêng (+ một câu Nối cặp gom cả chặng)
    expect(p.filter((q) => q.type !== "MATCH")).toHaveLength(5);
  });
  it("answers are among options and options are distinct", () => {
    for (let seed = 1; seed <= 200; seed++) {
      for (const stage of [0, 1, 2]) {
        for (const q of plan(seed, stage)) {
          if (q.type === "BLOCKS") {
            expect(q.prompt.tokens!.join(" ")).not.toBe(q.answer);
            expect([...q.prompt.tokens!].sort()).toEqual(tokenizeSentence(q.answer).sort());
          } else if (q.type === "SPELL") {
            expect(q.prompt.letters!.join("")).not.toBe(q.answer);
            expect([...q.prompt.letters!].sort().join("")).toBe([...q.answer].sort().join(""));
          } else if (q.type === "MATCH") {
            expect(q.prompt.left).toHaveLength(q.prompt.right!.length);
            expect(new Set(q.prompt.left).size).toBe(q.prompt.left!.length);
            expect(new Set(q.prompt.right).size).toBe(q.prompt.right!.length);
            expect(q.answer.split("|")).toHaveLength(q.prompt.left!.length);
          } else {
            expect(q.options).toContain(q.answer);
            expect(new Set(q.options).size).toBe(q.options.length);
            expect(q.options.length).toBe(4);
          }
        }
      }
    }
  });
  it("balances question types across the lesson (≥ 4 loại khác nhau, không loại nào chiếm hết)", () => {
    const all = [0, 1, 2].flatMap((s) => plan(11, s).filter((q) => q.type !== "MATCH").map((q) => q.type));
    expect(new Set(all).size).toBeGreaterThanOrEqual(4);
    const max = Math.max(...[...new Set(all)].map((t) => all.filter((x) => x === t).length));
    expect(max).toBeLessThanOrEqual(5);
  });
  it("không có ảnh/REPLY (như kho thật) vẫn đủ loại câu hỏi dựng từ chính từ vựng", () => {
    const real: Word[] = lesson.words.map((w) => ({ ...w, drills: { cloze: w.drills?.cloze, reply: null }, image: { kind: "NONE" as const } }));
    const types = new Set([0, 1, 2].flatMap((s) => buildStagePlan({ lesson: { lesson_id: "R", words: real }, reviewWords: [], bank, seed: 9, stageIdx: s, reviewCapSession: 5 }).map((q) => q.type)));
    expect(types.has("AUDIO_PICK")).toBe(false);
    expect(types.has("REPLY")).toBe(false);
    for (const t of ["CLOZE", "LISTEN", "REVERSE", "SPELL", "MATCH"]) expect(types.has(t as never), t).toBe(true);
  });
  it("dữ liệu tối thiểu (không drill/ảnh/ví dụ ngắn): chỉ dùng loại dựng từ từ vựng, mỗi từ vẫn có câu", () => {
    const bare: Word[] = lesson.words.map((w) => ({ ...w, drills: {}, image: { kind: "NONE" as const }, examples: [{ ...w.examples[0]!, en: "Too short" }] }));
    const p = buildStagePlan({ lesson: { lesson_id: "X", words: bare }, reviewWords: [], bank, seed: 3, stageIdx: 0, reviewCapSession: 5 });
    expect(p.every((q) => ["MEANING", "REVERSE", "LISTEN", "SPELL", "MATCH"].includes(q.type))).toBe(true);
    expect(p.filter((q) => q.type !== "MATCH")).toHaveLength(5);
    expect(new Set(p.filter((q) => q.type !== "MATCH").map((q) => q.word_id)).size).toBe(5);
  });
  it("REVERSE/LISTEN: 4 từ khác nhau, không có nhiễu trùng nghĩa với đáp án", () => {
    const meaningOf = new Map([...bank.values()].map((b) => [b.word, b.meaning_vi]));
    let seen = 0;
    for (let seed = 1; seed <= 100; seed++) for (const st of [0, 1, 2]) for (const q of plan(seed, st)) {
      if (q.type !== "REVERSE" && q.type !== "LISTEN") continue;
      seen++;
      expect(q.options).toHaveLength(4);
      expect(new Set(q.options.map((o) => o.toLowerCase())).size).toBe(4);
      const correctMeaning = meaningOf.get(q.answer);
      for (const o of q.options) if (o !== q.answer) expect(meaningOf.get(o)).not.toBe(correctMeaning);
    }
    expect(seen).toBeGreaterThan(50);
  });
  it("CLOZE mang theo bản dịch tiếng Việt của câu để đáp án không mơ hồ", () => {
    const cloze = [0, 1, 2].flatMap((s) => plan(2, s)).filter((q) => q.type === "CLOZE");
    expect(cloze.length).toBeGreaterThan(0);
    for (const q of cloze) expect(q.prompt.sentence_vi, q.qid).toBeTruthy();
  });
  it("MATCH: đáp án chuẩn độc lập thứ tự cột; bỏ qua từ trùng nghĩa; <4 cặp thì không dựng", () => {
    expect(canonicalMatch([{ en: "b", vi: "2" }, { en: "a", vi: "1" }])).toBe(canonicalMatch([{ en: "a", vi: "1" }, { en: "b", vi: "2" }]));
    const dup: Word[] = lesson.words.map((w) => ({ ...w, meaning_vi: "giống nhau" }));
    const p = buildStagePlan({ lesson: { lesson_id: "D", words: dup }, reviewWords: [], bank, seed: 4, stageIdx: 0, reviewCapSession: 5 });
    expect(p.some((q) => q.type === "MATCH")).toBe(false);
  });
  it("review words: <=2 per stage, <= cap, excluded if in lesson, chỉ dạng nhận diện", () => {
    const p = plan(5, 0, reviewWords);
    expect(p).toHaveLength(8);
    expect(p.filter((q) => q.is_review)).toHaveLength(2);
    expect(p.filter((q) => q.is_review).every((q) => ["MEANING", "REVERSE", "LISTEN"].includes(q.type))).toBe(true);
    const inLesson = reviewForStage([lesson.words[0]!, ...reviewWords], new Set(lesson.words.map((w) => w.word_id)), 0, 5);
    expect(inLesson.some((w) => w.word_id === lesson.words[0]!.word_id)).toBe(false);
    expect(reviewForStage(reviewWords, new Set(), 2, 5)).toHaveLength(1); // cap 5 -> chặng 3 chỉ còn 1
    expect(reviewForStage(reviewWords, new Set(), 0, 0)).toHaveLength(0);
  });
  it("meaning options fall back to lesson words when bank lacks distractors", () => {
    const w: Word = { ...lesson.words[0]!, distractor_ids: [], drills: {}, image: { kind: "NONE" }, examples: [{ ...lesson.words[0]!.examples[0]!, en: "No" }] };
    const p = buildStagePlan({ lesson: { lesson_id: "Y", words: [w, ...lesson.words.slice(1)] }, reviewWords: [], bank: new Map(), seed: 1, stageIdx: 0, reviewCapSession: 5 });
    expect(p.find((q) => q.options.length > 0)!.options.length).toBeGreaterThanOrEqual(2);
  });
  it("cloze with a malformed blank is skipped", () => {
    const w: Word = { ...lesson.words[0]!, drills: { cloze: { example_id: "ex1", sentence: "no blank here", answer: "x", options: { kind: "VOCAB", distractors: ["a", "b", "c"] } } } };
    const p = buildStagePlan({ lesson: { lesson_id: "Z", words: [w, ...lesson.words.slice(1)] }, reviewWords: [], bank, seed: 1, stageIdx: 0, reviewCapSession: 5 });
    expect(p.find((q) => q.word_id === w.word_id)!.type).not.toBe("CLOZE");
  });
});

describe("shuffleTokens", () => {
  it("never returns the original order; null for identical tokens", () => {
    for (let s = 1; s < 100; s++) {
      const t = ["a", "b", "c", "d"];
      expect(shuffleTokens(t, mulberry32(s))!.join(" ")).not.toBe("a b c d");
    }
    expect(shuffleTokens(["x", "x", "x", "x"], mulberry32(1))).toBeNull();
  });
});

describe("gradeStage", () => {
  const p = plan(21, 0);
  it("grades by plan, never trusting the client", () => {
    const all = gradeStage(p, p.map((q) => ({ qid: q.qid, value: q.answer })));
    expect(all).toMatchObject({ correct: 6, total: 6 });
    const none = gradeStage(p, []);
    expect(none).toMatchObject({ correct: 0, total: 6 });
  });
  it("ignores unknown qids and duplicate answers (first wins)", () => {
    const q0 = p[0]!;
    const r = gradeStage(p, [
      { qid: "nope", value: "x" },
      { qid: q0.qid, value: "WRONG" },
      { qid: q0.qid, value: q0.answer },
    ]);
    expect(r.correct).toBe(0);
    expect(r.perQuestion).toHaveLength(6);
  });
});
