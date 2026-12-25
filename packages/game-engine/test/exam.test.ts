import { describe, expect, it } from "vitest";
import { estimateScaled, EXAM_SECTIONS, gradeExam, optionOrder, partsOf, pickExam, pickTasks, type ExamSet, type TaskKind } from "../src";

const sets: ExamSet[] = [
  ...Array.from({ length: 60 }, (_, i) => ({ id: `P1-${i}`, part: 1, n: 1 })), ...Array.from({ length: 80 }, (_, i) => ({ id: `P2-${i}`, part: 2, n: 1 })),
  ...Array.from({ length: 40 }, (_, i) => ({ id: `P3-${i}`, part: 3, n: 3 })), ...Array.from({ length: 40 }, (_, i) => ({ id: `P4-${i}`, part: 4, n: 2 })),
  ...Array.from({ length: 90 }, (_, i) => ({ id: `P5-${i}`, part: 5, n: 1 })), ...Array.from({ length: 20 }, (_, i) => ({ id: `P6-${i}`, part: 6, n: 3 })), ...Array.from({ length: 60 }, (_, i) => ({ id: `P7-${i}`, part: 7, n: 1 + (i % 3) })),
];
const seconds = { "1": 25, "2": 20, "3": 35, "4": 35, "5": 25, "6": 35, "7": 60 };
const pick = (section: (typeof EXAM_SECTIONS)[number], minutes: number, seed = 1, seen = new Map<string, number>()) => pickExam(sets, { section, minutes, seconds, seen, seed });
const count = (xs: ExamSet[]) => xs.reduce((a, s) => a + s.n, 0);

describe("luyện đề", () => {
  it("số câu vừa với số phút, lâu hơn thì nhiều câu hơn; không trùng bộ câu", () => {
    expect(count(pick("P5", 10))).toBe(24);
    for (const s of EXAM_SECTIONS) {
      const [a, b, c] = [10, 15, 20].map((m) => pick(s, m)) as [ExamSet[], ExamSet[], ExamSet[]];
      expect(count(a)).toBeLessThan(count(b)); expect(count(b)).toBeLessThan(count(c));
      expect(new Set(c.map((x) => x.id)).size).toBe(c.length);
      expect(new Set(c.map((x) => x.part))).toEqual(new Set(partsOf(s).map(([p]) => p)));
      const used = c.reduce((t, x) => t + x.n * seconds[String(x.part) as "1"], 0);
      expect(Math.abs(used - 1200), s).toBeLessThan(150);
    }
  });
  it("cùng seed ra cùng đề; câu chưa gặp luôn được chọn trước", () => {
    expect(pick("READING", 15, 7)).toEqual(pick("READING", 15, 7));
    expect(pick("READING", 15, 7)).not.toEqual(pick("READING", 15, 8));
    const first = pick("P5", 20), seen = new Map(first.map((x) => [x.id, 1]));
    expect(pick("P5", 15, 3, seen).some((x) => seen.has(x.id))).toBe(false);
  });
  it("kho thiếu câu thì trả ít hơn, thiếu hẳn Part thì bỏ Part đó; kho rỗng trả rỗng", () => {
    expect(count(pickExam(sets.filter((s) => s.id === "P6-1"), { section: "P6", minutes: 20, seconds, seen: new Map(), seed: 1 }))).toBe(3);
    expect(new Set(pickExam(sets.filter((s) => s.part !== 6), { section: "READING", minutes: 20, seconds: {}, seen: new Map(), seed: 1 }).map((s) => s.part))).toEqual(new Set([5, 7]));
    expect(pickExam([], { section: "P1", minutes: 10, seconds, seen: new Map(), seed: 1 })).toEqual([]);
  });
  it("xáo lựa chọn là hoán vị và tất định", () => {
    expect([...optionOrder(4, 9)].sort()).toEqual([0, 1, 2, 3]);
    expect(optionOrder(4, 9)).toEqual(optionOrder(4, 9));
  });
  it("chấm: bỏ trống và ngoài phạm vi là sai, tách theo Part", () => {
    const key = [{ qid: "a", part: 5, answer: 1 }, { qid: "b", part: 5, answer: 0 }, { qid: "c", part: 7, answer: 2 }, { qid: "d", part: 7, answer: 3 }];
    expect(gradeExam(key, new Map<string, number | null>([["a", 1], ["b", null], ["c", 0], ["lạ", 3]]))).toEqual({ correct: 1, total: 4, answered: 2, percent: 25, parts: { 5: { correct: 1, total: 2 }, 7: { correct: 0, total: 2 } } });
    expect(gradeExam([], new Map()).percent).toBe(0);
  });
  it("ước tính 5–495, bội của 5, tăng dần", () => {
    expect([0, 50, 100].map(estimateScaled)).toEqual([5, 250, 495]);
    for (let p = 0; p <= 100; p++) expect(estimateScaled(p) % 5).toBe(0);
  });
  it("bài Nói/Viết: đủ dạng theo số phút, đúng thứ tự đề thật", () => {
    const kinds: TaskKind[] = ["ESSAY", "EMAIL", "PHOTO_SENTENCE", "OPINION", "INFO", "ANSWER", "PHOTO_TALK", "READ_ALOUD"];
    const tasks = kinds.flatMap((kind) => Array.from({ length: 8 }, (_, i) => ({ kind, id: `${kind}${i}` })));
    expect([...new Set(pickTasks(tasks, "SPEAKING", 20, 1).map((t) => t.kind))]).toEqual(["READ_ALOUD", "PHOTO_TALK", "ANSWER", "INFO", "OPINION"]);
    expect(pickTasks(tasks, "WRITING", 10, 1).map((t) => t.kind)).toEqual(["PHOTO_SENTENCE", "PHOTO_SENTENCE", "PHOTO_SENTENCE", "EMAIL"]);
    expect(pickTasks(tasks, "WRITING", 5, 1)).toHaveLength(4);
    expect(pickTasks(tasks, "WRITING", 60, 1).at(-1)!.kind).toBe("ESSAY");
    expect(new Set(pickTasks(tasks, "SPEAKING", 15, 2).map((t) => t.id)).size).toBe(8);
  });
});
