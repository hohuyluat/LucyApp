import { describe, expect, it } from "vitest";
import type { Word } from "@lucy/schemas";
import { addDays, applyReview, buildReviewPlan, enrollNewWord, isDue, isMastered, mulberry32, type SrsProgress } from "../src";
import { bank, lesson } from "./fixtures";

const words: Word[] = lesson.words;

describe("buildReviewPlan", () => {
  it("mỗi từ một câu, xác định theo seed, đáp án nằm trong lựa chọn", () => {
    const items = words.slice(0, 10).map((word, i) => ({ word, level: i % 5 }));
    const a = buildReviewPlan({ items, bank, seed: 7 });
    expect(a).toEqual(buildReviewPlan({ items, bank, seed: 7 }));
    expect(new Set(a.map((q) => q.word_id)).size).toBe(10);
    expect(new Set(a.map((q) => q.qid)).size).toBe(10);
    for (const q of a) if (q.options.length) expect(q.options).toContain(q.answer);
    expect(a.every((q) => q.is_review)).toBe(true);
  });
  it("từ mới chỉ hỏi dạng nhận biết, từ gần thuộc phải tự dùng được", () => {
    const at = (level: number) => new Set(buildReviewPlan({ items: words.map((word) => ({ word, level })), bank, seed: 1 }).map((q) => q.type));
    for (const t of at(0)) expect(["MEANING", "REVERSE", "LISTEN"]).toContain(t);
    for (const t of at(4)) expect(["SPELL", "CLOZE", "BLOCKS", "MEANING"]).toContain(t);
    expect(at(4).has("SPELL")).toBe(true);
  });
  it("phiên chỉ có một từ vẫn đủ lựa chọn nhờ từ mượn thêm", () => {
    const lone = { ...words[0]!, distractor_ids: [] };
    const [q] = buildReviewPlan({ items: [{ word: lone, level: 0 }], fillers: words.slice(5, 12), bank: new Map(), seed: 3 });
    expect(q!.options).toHaveLength(4);
  });
});

/** Mỗi ngày học `fresh` từ mới và ôn tối đa `budget` từ đến hạn; người học nhớ đúng `p` số lần. */
function simulate(days: number, fresh: number, budget: number, p: number) {
  const rng = mulberry32(42), all: SrsProgress[] = [], load: number[] = [];
  let left = 0, today = "2027-01-01";
  for (let d = 0; d < days; d++) {
    const due = all.map((x, i) => ({ x, i })).filter(({ x }) => isDue(x, today)).sort((a, b) => a.x.next_review_date.localeCompare(b.x.next_review_date));
    load.push(Math.min(due.length, budget));
    for (const { x, i } of due.slice(0, budget)) all[i] = applyReview(x, rng() < p, today);
    left = Math.max(0, due.length - budget);
    for (let k = 0; k < fresh; k++) all.push(enrollNewWord(today));
    today = addDays(today, 1);
  }
  const avg = (xs: number[]) => Math.round(xs.reduce((a, b) => a + b, 0) / xs.length);
  return { peak: Math.max(...load), avg: avg(load), lastMonth: avg(load.slice(-30)), left, total: all.length, mastered: all.filter(isMastered).length };
}
describe("tải ôn tập trong 90 ngày", () => {
  it("15 từ mới/ngày và ôn hết từ đến hạn: không dồn, tháng cuối trung bình dưới 100 từ/ngày", () => {
    const r = simulate(90, 15, Infinity, 0.9);
    if (process.env.SHOW_SIM) console.log("SIM", { p90: r, p80: simulate(90, 15, Infinity, 0.8), n20: simulate(90, 20, Infinity, 0.9), n30: simulate(90, 30, Infinity, 0.9), cap60: simulate(90, 15, 60, 0.9) });
    expect(r).toMatchObject({ left: 0, total: 1350 });
    expect(r.lastMonth).toBeLessThan(100);
    expect(r.mastered).toBeGreaterThan(900);
  });
  it("chỉ ôn 5 từ/ngày như trước đây thì dồn hàng trăm từ", () => {
    expect(simulate(90, 15, 5, 0.9).left).toBeGreaterThan(500);
  });
});
