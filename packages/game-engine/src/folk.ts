import { matcher, tilesOf, typingLine } from "./chat";
import type { Typing } from "./home";

/* ---------- Ô ăn quan ----------
 * 12 ô xếp vòng: 0–4 là năm ô của người chơi (trái → phải), 5 là ô quan bên phải, 6–10 là năm ô của đối thủ (phải → trái), 11 là ô quan bên trái.
 * Rải mỗi ô một quân; hết quân mà ô kế còn dân thì bốc rải tiếp, gặp ô quan thì dừng; ô kế trống thì ăn ô sau nó, cứ trống–có quân thì ăn liền. Quan tính 10 điểm. */
export type Side = 0 | 1;
/** Đi sang phải của người chơi là +1. */
export type Dir = 1 | -1;
export interface Move { cell: number; dir: Dir }
export interface Oaq { cells: readonly number[]; /** quan còn ở ô 5 và ô 11 không */ quan: readonly [boolean, boolean]; score: readonly [number, number]; turn: Side; over: boolean }
/** Từng nhịp để diễn trên bàn. */
export interface OaqBeat { kind: "TAKE" | "DROP" | "EAT" | "FILL" | "END"; cell: number; n: number; cells: readonly number[]; quan: readonly [boolean, boolean]; score: readonly [number, number] }
export const QUAN = 10;
export const NEW_OAQ: Oaq = { cells: [5, 5, 5, 5, 5, 0, 5, 5, 5, 5, 5, 0], quan: [true, true], score: [0, 0], turn: 0, over: false };
const isQuan = (c: number) => c === 5 || c === 11, wrap = (c: number) => (c + 12) % 12, own = (s: Side) => (s === 0 ? [0, 1, 2, 3, 4] : [6, 7, 8, 9, 10]);
export const oaqMoves = (g: Oaq): Move[] => (g.over ? [] : own(g.turn).filter((c) => g.cells[c]! > 0).flatMap((cell): Move[] => [{ cell, dir: 1 }, { cell, dir: -1 }]));

export function oaqPlay(g: Oaq, m: Move): { state: Oaq; beats: OaqBeat[] } {
  if (g.over || !own(g.turn).includes(m.cell) || !g.cells[m.cell]) return { state: g, beats: [] };
  const cells = [...g.cells], quan: [boolean, boolean] = [...g.quan], score: [number, number] = [...g.score], me = g.turn, beats: OaqBeat[] = [];
  const beat = (kind: OaqBeat["kind"], cell: number, n: number) => beats.push({ kind, cell, n, cells: [...cells], quan: [...quan], score: [...score] });
  const quanAt = (c: number) => (c === 5 ? quan[0] : c === 11 ? quan[1] : false), empty = (c: number) => !cells[c] && !quanAt(c);
  let at = m.cell, hand = cells[at]!; cells[at] = 0; beat("TAKE", at, hand);
  for (;;) {
    while (hand > 0) { at = wrap(at + m.dir); cells[at]!++; hand--; beat("DROP", at, 1); }
    const next = wrap(at + m.dir);
    if (!isQuan(next) && cells[next]! > 0) { at = next; hand = cells[at]!; cells[at] = 0; beat("TAKE", at, hand); continue; }
    if (!empty(next)) break; // ô quan còn quân: mất lượt
    let gap = next;
    for (;;) {
      const prey = wrap(gap + m.dir);
      if (!empty(gap) || empty(prey)) break;
      const n = cells[prey]! + (quanAt(prey) ? QUAN : 0);
      cells[prey] = 0; if (prey === 5) quan[0] = false; if (prey === 11) quan[1] = false;
      score[me] += n; beat("EAT", prey, n); gap = wrap(prey + m.dir);
    }
    break;
  }
  const over = !quan[0] && !quan[1] && !cells[5] && !cells[11], foe: Side = me === 0 ? 1 : 0;
  if (over) { for (const s of [0, 1] as const) for (const c of own(s)) { score[s] += cells[c]!; cells[c] = 0; } beat("END", 0, 0); }
  // hết dân ở năm ô nhà: rải năm quân đã ăn được (thiếu thì vay, điểm âm)
  else if (own(foe).every((c) => !cells[c])) { for (const c of own(foe)) cells[c] = 1; score[foe] -= 5; beat("FILL", own(foe)[0]!, 5); }
  return { state: { cells, quan, score, turn: foe, over }, beats };
}
/** Máy đi: tính trước `depth` nước; `luck` (0–1) chọn giữa các nước ngang nhau. */
export function oaqBest(g: Oaq, depth: number, luck = 0): Move | null {
  const me = g.turn, worth = (s: Oaq, d: number, a: number, b: number): number => {
    const moves = d > 0 ? oaqMoves(s) : [];
    if (!moves.length) return s.score[me] - s.score[me === 0 ? 1 : 0];
    let best = s.turn === me ? -Infinity : Infinity;
    for (const m of moves) { const v = worth(oaqPlay(s, m).state, d - 1, a, b); if (s.turn === me) { best = Math.max(best, v); a = Math.max(a, v); } else { best = Math.min(best, v); b = Math.min(b, v); } if (a >= b) break; }
    return best;
  };
  const all = oaqMoves(g).map((m) => ({ m, v: worth(oaqPlay(g, m).state, depth - 1, -Infinity, Infinity) })), top = Math.max(...all.map((x) => x.v)), good = all.filter((x) => x.v === top);
  return good[Math.min(good.length - 1, Math.floor(luck * good.length))]?.m ?? null;
}
const NUM = ["one", "two", "three", "four", "five"], NUM_VI = ["một", "hai", "ba", "bốn", "năm"];
export interface OaqLine { say: string; vi: string; move: Move }
/** Câu ra lệnh cho mọi nước đi của người chơi. */
export const OAQ_LINES: readonly OaqLine[] = NUM.flatMap((n, cell) => ([[-1, "left", "trái"], [1, "right", "phải"]] as const).map(([dir, en, vi]): OaqLine => ({ say: `Take square ${n} and go ${en}.`, vi: `Bốc ô ${NUM_VI[cell]} rồi đi sang ${vi}`, move: { cell, dir } })));
export const oaqLine = (m: Move): OaqLine => OAQ_LINES.find((l) => l.move.cell === m.cell && l.move.dir === m.dir)!;
export const parseOaq = matcher<OaqLine>(OAQ_LINES.flatMap((l) => { const n = NUM[l.move.cell]!, d = l.move.dir < 0 ? "left" : "right"; return [l.say, `take the stones in square ${n} and go ${d}`, `pick square ${n} and go ${d}`, `pick up square ${n} and go ${d}`, `square ${n} go ${d}`].map((s) => [s, l] as const); }));
const oaqTiles = tilesOf(OAQ_LINES);
/** Thẻ từ: chỉ hiện những nước đi được. */
export const typingOaq = (g: Oaq) => (text: string): Typing<OaqLine> => typingLine(oaqTiles.filter((t) => g.cells[t.c.move.cell]! > 0), text);

/* ---------- Oẳn tù tì ---------- */
export const RPS = ["rock", "paper", "scissors"] as const;
export type Rps = (typeof RPS)[number];
export interface RpsLine { say: string; vi: string; pick: Rps }
const RPS_VI: Record<Rps, string> = { rock: "búa", paper: "bao", scissors: "kéo" };
export const RPS_LINES: readonly RpsLine[] = RPS.map((pick) => ({ say: `I choose ${pick}.`, vi: `Mình ra ${RPS_VI[pick]}`, pick }));
export const parseRps = matcher<RpsLine>(RPS_LINES.flatMap((l) => [l.say, l.pick, `i pick ${l.pick}`, `i play ${l.pick}`].map((s) => [s, l] as const)));
const rpsTiles = tilesOf(RPS_LINES);
export const typingRps = (text: string): Typing<RpsLine> => typingLine(rpsTiles, text);
/** 1 = thắng, 0 = hòa, -1 = thua; kèm câu giải thích. */
export function rpsJudge(me: Rps, foe: Rps): { win: 1 | 0 | -1; en: string; vi: string } {
  if (me === foe) return { win: 0, en: "It's a tie! Let's play again.", vi: "Hòa rồi! Chơi lại nào." };
  const WHY: Record<Rps, [string, string]> = { rock: ["Rock breaks scissors.", "Búa đập gãy kéo."], paper: ["Paper covers rock.", "Bao trùm búa."], scissors: ["Scissors cut paper.", "Kéo cắt bao."] };
  const win = (RPS.indexOf(me) - RPS.indexOf(foe) + 3) % 3 === 1, [en, vi] = WHY[win ? me : foe];
  return win ? { win: 1, en: `${en} You win!`, vi: `${vi} Bạn thắng!` } : { win: -1, en: `${en} I win!`, vi: `${vi} Mình thắng!` };
}
