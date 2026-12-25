import { describe, expect, it } from "vitest";
import { nextStreet, NEW_OAQ, OAQ_LINES, oaqBest, oaqLine, oaqMoves, oaqPlay, parseOaq, parseRps, QUAN, RPS, RPS_LINES, rpsJudge, STREET, streetById, streetSay, typingOaq, typingRps, typingStreet, type Oaq, type Typing } from "../src";

const byTiles = (ahead: (t: string) => Typing<unknown>, say: string) => { let text = ""; for (const w of say.replace(/[.?!]$/, "").split(" ")) { expect(ahead(text).words, `${say} @ ${text}`).toContain(w); text += `${w} `; } return text; };
const worth = (g: Oaq) => g.cells.reduce((a, b) => a + b, 0) + g.score[0] + g.score[1] + g.quan.filter(Boolean).length * QUAN;

describe("tình huống ngoài phố", () => {
  it("mọi bước ghép được bằng thẻ; nói đúng thì qua bước; nói sớm, nói lại, bẫy đều có phản hồi riêng", () => {
    for (const s of STREET) {
      s.steps.forEach((x, i) => {
        const text = byTiles(typingStreet(s), x.say);
        expect(streetSay(s, i, text)).toEqual({ kind: "OK", mend: false }); for (const a of x.also ?? []) expect(streetSay(s, i, a).kind).toBe("OK");
        if (i > 0) { expect(streetSay(s, 0, x.say).kind).toBe("EARLY"); expect(streetSay(s, i, s.steps[0]!.say).kind).toBe("PAST"); }
        expect(x.done.en + x.done.vi + x.goal).toBeTruthy();
      });
      for (const p of s.traps) { byTiles(typingStreet(s), p.say); expect(streetSay(s, 0, p.say)).toEqual({ kind: "TRAP", why: p.why }); }
    }
    const c = streetById("CROSS")!; expect(streetSay(c, 1, "wait for green light")).toEqual({ kind: "OK", mend: true }); expect(streetSay(c, 0, "banana").kind).toBe("HUH"); expect(streetSay(c, 0, " ").kind).toBe("EMPTY"); expect(streetById("???")).toBeUndefined();
  });
  it("xoay vòng: chưa gặp thì trước, gặp hết thì lấy cái lâu nhất", () => {
    expect(nextStreet([]).id).toBe(STREET[0]!.id); expect(nextStreet([STREET[0]!.id]).id).toBe(STREET[1]!.id);
    const all = STREET.map((s) => s.id); expect(nextStreet(all).id).toBe(all[all.length - 1]);
  });
});
describe("ô ăn quan", () => {
  it("rải, bốc tiếp, dừng trước ô quan", () => {
    const { state, beats } = oaqPlay(NEW_OAQ, { cell: 0, dir: 1 });
    expect(beats[0]).toMatchObject({ kind: "TAKE", cell: 0, n: 5 }); expect(beats.filter((b) => b.kind === "TAKE").length).toBeGreaterThan(1); expect(state.turn).toBe(1); expect(worth(state)).toBe(70);
  });
  it("ăn liền hai ô, ăn cả quan", () => {
    const g: Oaq = { ...NEW_OAQ, cells: [1, 0, 0, 3, 0, 2, 5, 5, 5, 5, 5, 0] };
    const { state, beats } = oaqPlay(g, { cell: 0, dir: 1 }); // rải vào ô 1; ô 2 trống → ăn ô 3 (3); ô 4 trống → ăn quan ô 5 (10 + 2)
    expect(beats.filter((b) => b.kind === "EAT").map((b) => [b.cell, b.n])).toEqual([[3, 3], [5, 12]]); expect(state.score).toEqual([15, 0]); expect(state.quan).toEqual([false, true]);
  });
  it("hai ô trống liền thì mất lượt; nước không hợp lệ bị bỏ qua", () => {
    const g: Oaq = { ...NEW_OAQ, cells: [1, 0, 0, 0, 4, 0, 5, 5, 5, 5, 5, 0] };
    expect(oaqPlay(g, { cell: 0, dir: 1 }).state.score).toEqual([0, 0]); expect(oaqPlay(g, { cell: 1, dir: 1 }).beats).toEqual([]); expect(oaqPlay(g, { cell: 7, dir: 1 }).state).toBe(g);
  });
  it("hết dân thì rải năm quân; hết quan thì chia dân còn lại", () => {
    const fill = oaqPlay({ ...NEW_OAQ, cells: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }, { cell: 0, dir: 1 }); expect(fill.state.cells.slice(6, 11)).toEqual([1, 1, 1, 1, 1]); expect(fill.state.score[1]).toBe(-5);
    const end = oaqPlay({ ...NEW_OAQ, quan: [true, false], cells: [2, 0, 0, 1, 0, 0, 3, 0, 0, 0, 0, 0] }, { cell: 3, dir: -1 }).state; expect(end.over).toBe(false);
    const g: Oaq = { ...NEW_OAQ, quan: [true, false], cells: [0, 0, 1, 0, 0, 0, 3, 0, 0, 0, 0, 0] }, r = oaqPlay(g, { cell: 2, dir: 1 }).state; expect(r).toMatchObject({ over: true, score: [11, 3] }); expect(oaqMoves(r)).toEqual([]); expect(oaqBest(r, 2)).toBeNull(); expect(oaqPlay(r, { cell: 0, dir: 1 }).beats).toEqual([]);
  });
  it("máy đấu máy: luôn kết thúc, không mất quân; tính trước thắng đi bừa", () => {
    let strong = 0;
    for (let k = 0; k < 12; k++) {
      let g = NEW_OAQ, n = 0;
      while (!g.over && n < 400) { const all = oaqMoves(g); g = oaqPlay(g, g.turn === 1 ? oaqBest(g, 3, (n * 0.37) % 1)! : all[(n * 7 + k * 5) % all.length]!).state; n++; expect(worth(g)).toBe(70); }
      expect(g.over).toBe(true); if (g.score[1] > g.score[0]) strong++;
    }
    expect(strong).toBeGreaterThanOrEqual(10);
  });
  it("mười câu ra lệnh ghép được bằng thẻ; ô trống không hiện thẻ", () => {
    for (const l of OAQ_LINES) { const p = parseOaq(byTiles(typingOaq(NEW_OAQ), l.say)); expect(p.kind === "OK" && p.hit).toBe(l); expect(oaqLine(l.move)).toBe(l); }
    expect(typingOaq({ ...NEW_OAQ, cells: NEW_OAQ.cells.map((n, i) => (i === 2 ? 0 : n)) })("Take square ").words).not.toContain("three");
  });
});
it("oẳn tù tì: đủ chín cặp", () => {
  for (const a of RPS) for (const b of RPS) expect(rpsJudge(a, b).win + rpsJudge(b, a).win).toBe(0);
  expect(rpsJudge("rock", "scissors").win).toBe(1); expect(rpsJudge("paper", "scissors").en).toBe("Scissors cut paper. I win!");
  for (const l of RPS_LINES) { const p = parseRps(byTiles(typingRps, l.say)); expect(p.kind === "OK" && p.hit).toBe(l); }
});
