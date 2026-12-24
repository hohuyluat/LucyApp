import { describe, expect, it } from "vitest";
import { lessons } from "./fixtures";
import { arcadeBegin, arcadeStep, ARCADE_GAMES, ARCADE_SPEC, buildArcadeRounds, gradeArcade, multiplierOf, speedBonusOf } from "../src";

const words = lessons.flatMap((l) => l.words);

describe("game giải trí: sinh đề", () => {
  for (const game of ARCADE_GAMES) {
    it(`${game}: xác định theo seed, đủ số câu, đáp án nằm trong lựa chọn`, () => {
      const a = buildArcadeRounds({ game, words, seed: 7, count: 20 });
      expect(a).toEqual(buildArcadeRounds({ game, words, seed: 7, count: 20 }));
      expect(a).not.toEqual(buildArcadeRounds({ game, words, seed: 8, count: 20 }));
      expect(a).toHaveLength(20);
      expect(new Set(a.map((r) => r.rid)).size).toBe(20);
      for (const r of a) {
        expect(r.options).toHaveLength(ARCADE_SPEC[game].options);
        expect(new Set(r.options).size).toBe(r.options.length);
        expect(r.options).toContain(r.answer);
      }
      expect(a.filter((r) => r.kind === "GRAMMAR").length).toBe(Math.floor(20 / ARCADE_SPEC[game].grammarEvery));
    });
  }
  it("chỉ hỏi các từ đứng đầu danh sách, nhiễu được lấy từ cả kho", () => {
    const r = buildArcadeRounds({ game: "MONSTER", words, seed: 11, count: 10 });
    expect(new Set(r.map((x) => x.word_id))).toEqual(new Set(words.slice(0, 10).map((w) => w.word_id)));
  });
  it("kho quá nhỏ hoặc rỗng → không có đề", () => {
    expect(buildArcadeRounds({ game: "MONSTER", words: [], seed: 1, count: 10 })).toEqual([]);
    expect(buildArcadeRounds({ game: "MONSTER", words: words.slice(0, 2).map((w) => ({ ...w, drills: { cloze: null, reply: null } })), seed: 1, count: 10 })).toEqual([]);
  });
  it("kho ít hơn số câu thì quay vòng; câu khuyết hỏng hoặc thiếu nhiễu → thay bằng câu từ", () => {
    const bad = words.slice(0, 6).map((w, i) => ({ ...w, drills: { reply: null, cloze: i % 2 ? { ...w.drills.cloze!, sentence: "no blank here" } : { ...w.drills.cloze!, options: { ...w.drills.cloze!.options, distractors: ["x"] } } } }));
    const r = buildArcadeRounds({ game: "RUNNER", words: bad, seed: 3, count: 14 });
    expect(r).toHaveLength(14);
    expect(r.every((x) => x.kind === "WORD")).toBe(true);
  });
});

describe("game giải trí: chấm điểm", () => {
  const rounds = buildArcadeRounds({ game: "MONSTER", words, seed: 5, count: 10 });
  const ans = (i: number, ok = true) => ({ rid: rounds[i]!.rid, value: ok ? rounds[i]!.answer : "" });

  it("đúng hết", () => {
    expect(gradeArcade(rounds, rounds.map((_, i) => ans(i)), 3)).toMatchObject({ correct: 10, played: 10, best_combo: 10, lives_left: 3, wrong_word_ids: [] });
  });
  it("hết mạng thì các câu gửi thêm không được tính", () => {
    const g = gradeArcade(rounds, [ans(0), ans(1, false), ans(2, false), ans(3, false), ans(4), ans(5)], 3);
    expect(g).toMatchObject({ correct: 1, played: 4, lives_left: 0, best_combo: 1 });
    expect(g.wrong_word_ids).toHaveLength(3);
  });
  it("bỏ trống giữa chừng thì dừng; rid lạ bỏ qua; trùng rid lấy lần đầu", () => {
    expect(gradeArcade(rounds, [ans(0), ans(2)], 3).played).toBe(1);
    expect(gradeArcade(rounds, [{ rid: "99:x", value: "a" }], 3).played).toBe(0);
    expect(gradeArcade(rounds, [ans(0, false), ans(0)], 3)).toMatchObject({ correct: 0, played: 1 });
  });
});

describe("game giải trí: điểm, combo, khiên", () => {
  const run = (marks: boolean[], boss = false) => marks.reduce((s, ok) => arcadeStep(s, ok, boss).state, arcadeBegin(3));
  it("hệ số tăng theo chuỗi đúng và dừng ở ×4; câu trùm gấp đôi", () => {
    expect([1, 2, 3, 4, 5, 6, 7, 20].map(multiplierOf)).toEqual([1, 1, 2, 2, 3, 3, 4, 4]);
    expect(run([true, true, true]).score).toBe(400);
    expect(arcadeStep(arcadeBegin(3), true, true).gained).toBe(200);
  });
  it("chuỗi 4 câu được khiên, khiên đỡ đúng một lần sai", () => {
    const four = run([true, true, true, true]);
    expect(four.shield).toBe(true);
    const hit = arcadeStep(four, false, false);
    expect(hit).toMatchObject({ shielded: true, state: { lives: 3, shield: false, combo: 0 } });
    expect(arcadeStep(hit.state, false, false).state.lives).toBe(2);
  });
  it("server chấm tính cả khiên và điểm", () => {
    const rounds = buildArcadeRounds({ game: "MONSTER", words, seed: 5, count: 10 });
    const g = gradeArcade(rounds, rounds.map((r, i) => ({ rid: r.rid, value: i === 4 ? "" : r.answer })), 3);
    expect(g).toMatchObject({ correct: 9, played: 10, lives_left: 3 });
    expect(g.score).toBeGreaterThan(1000);
  });
});

describe("game giải trí: thưởng tốc độ & ngôi sao hy vọng", () => {
  it("trả lời nhanh được cộng thêm điểm, không nhân theo chuỗi", () => {
    expect(speedBonusOf(1_500)).toBe(50);
    expect(speedBonusOf(3_000)).toBe(25);
    expect(speedBonusOf(9_000)).toBe(0);
    expect(speedBonusOf(undefined)).toBe(0);
    expect(arcadeStep(arcadeBegin(3), true, false, 1_000)).toMatchObject({ gained: 150, speed_bonus: 50 });
  });
  it("chuỗi 8 câu đúng hồi 1 mạng, không vượt số mạng ban đầu", () => {
    let s = arcadeBegin(3);
    s = arcadeStep(s, false, false).state; // còn 2 mạng
    let last = s;
    for (let i = 0; i < 8; i++) { const st = arcadeStep(last, true, false); last = st.state; if (st.hope) expect(st.state.lives).toBe(3); }
    expect(last.lives).toBe(3);
    // đủ mạng thì không hồi thêm
    const full = [1, 2, 3, 4, 5, 6, 7].reduce((x) => arcadeStep(x, true, false).state, arcadeBegin(3));
    expect(arcadeStep(full, true, false)).toMatchObject({ hope: false, state: { lives: 3 } });
  });
  it("gradeArcade nhận thời gian trả lời và tính thưởng tốc độ", () => {
    const rounds = buildArcadeRounds({ game: "MONSTER", words, seed: 5, count: 10 });
    const fast = gradeArcade(rounds, rounds.map((r) => ({ rid: r.rid, value: r.answer, ms: 500 })), 3);
    const slow = gradeArcade(rounds, rounds.map((r) => ({ rid: r.rid, value: r.answer, ms: 60_000 })), 3);
    expect(fast.score - slow.score).toBe(50 * 10);
  });
  it("đặt ngôi sao hy vọng: chỉ dùng được 1 lần, đúng ×2 điểm, sai mất thêm 1 mạng", () => {
    const okBet = arcadeStep(arcadeBegin(3), true, false, undefined, true);
    expect(okBet).toMatchObject({ gained: 200, hope_placed: true, state: { hope_tokens: 0, lives: 3 } });
    // hết lượt đặt thì lần sau bị bỏ qua
    expect(arcadeStep(okBet.state, true, false, undefined, true)).toMatchObject({ gained: 100, hope_placed: false, state: { hope_tokens: 0 } });
    // đặt sai mất 2 mạng (từ 3 còn 1)
    expect(arcadeStep(arcadeBegin(3), false, false, undefined, true)).toMatchObject({ gained: 0, hope_placed: true, state: { hope_tokens: 0, lives: 1 } });
  });
});

describe("nhịp thưởng tốc độ theo game", () => {
  it("Giao hàng nới ngưỡng vì phải lái xe; client và server dùng chung hệ số", () => {
    const { pace } = ARCADE_SPEC.DELIVERY;
    expect(speedBonusOf(4_500, pace)).toBe(50);
    expect(speedBonusOf(9_000, pace)).toBe(25);
    expect(speedBonusOf(4_500)).toBe(0);
    const rounds = buildArcadeRounds({ game: "DELIVERY", words, seed: 5, count: 10 });
    const g = gradeArcade(rounds, rounds.map((r) => ({ rid: r.rid, value: r.answer, ms: 4_500 })), 3, pace);
    const shown = rounds.reduce((s, r) => arcadeStep(s, true, r.kind === "GRAMMAR", 4_500, false, pace).state, arcadeBegin(3));
    expect(g.score).toBe(shown.score);
  });
});
