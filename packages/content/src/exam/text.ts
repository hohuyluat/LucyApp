import { hashString } from "../reply";
import { tokenize } from "../inflect";

/** Từ vựng + cặp từ liền nhau đếm từ kho câu do người viết (Tatoeba): dùng để loại câu sai ngữ pháp và chọn nhiễu, không phải mô hình sinh. */
export class Corpus {
  readonly words = new Map<string, number>();
  readonly pairs = new Map<string, number>();
  /** từ đứng giữa câu: số lần gặp, và số lần gặp ở từng cách viết hoa ("San", "TV") */
  private readonly mid = new Map<string, number>();
  private readonly cased = new Map<string, number>();
  /** bộ ba từ liền nhau, nén thành bảng bit (~2% nhận nhầm, đủ để lọc câu sai) */
  private readonly tri = new Uint8Array(1 << 26);
  constructor(lines: Iterable<string>) { this.add(lines); }
  /** `cased` = false: nguồn viết hoa không đáng tin (hội thoại gõ vội), không dùng để học cách viết hoa. */
  add(lines: Iterable<string>, cased = true): void {
    for (const l of lines) {
      let prev = "^", prev2 = "";
      for (const { text, start } of tokenize(l)) {
        const w = text.toLowerCase().replace(/’/g, "'");
        if (cased && prev !== "^" && !/[.?!:"“]\s*$/.test(l.slice(Math.max(0, start - 3), start))) { this.mid.set(w, (this.mid.get(w) ?? 0) + 1); if (/^[A-Z]/.test(text)) this.cased.set(text, (this.cased.get(text) ?? 0) + 1); }
        if (prev !== "^" && /[.,;:!?"()]/.test(l.slice(Math.max(0, start - 2), start))) { prev = "|"; prev2 = ""; }
        this.words.set(w, (this.words.get(w) ?? 0) + 1);
        const k = `${prev} ${w}`;
        this.pairs.set(k, (this.pairs.get(k) ?? 0) + 1);
        if (prev2) this.mark(`${prev2} ${prev} ${w}`);
        prev2 = prev; prev = w;
      }
    }
  }
  private slot(k: string): [number, number] { const h = hashString(k) >>> 0; return [(h >>> 3) & ((1 << 26) - 1), 1 << (h & 7)]; }
  private mark(k: string) { const [i, b] = this.slot(k); this.tri[i]! |= b; }
  triple(a: string, b: string, c: string): boolean { const [i, m] = this.slot(`${a} ${b} ${c}`); return (this.tri[i]! & m) !== 0; }
  /** Cách viết hoa của từ này khi gần như ai cũng viết hoa nó giữa câu (Monday, San, TV); null = từ thường. */
  properCase(w: string): string | null {
    const mid = this.mid.get(w) ?? 0, cap = w[0]!.toUpperCase() + w.slice(1), up = w.toUpperCase(), a = this.cased.get(cap) ?? 0, b = up === cap ? 0 : this.cased.get(up) ?? 0;
    return mid >= 20 && (a + b) / mid >= 0.95 ? (b > a ? up : cap) : null;
  }
  n(w: string): number { return this.words.get(w) ?? 0; }
  pair(a: string, b: string): number { return this.pairs.get(`${a} ${b}`) ?? 0; }
}

/** Câu "sạch" (`maxOdd` = số bộ ba từ lạ được phép): viết hoa đầu câu, có dấu kết, mọi từ thường gặp trong kho và mọi cặp từ liền nhau từng có người viết (tên riêng/số được bỏ qua). */
export function isClean(s: string, c: Corpus, minPair = 2, maxOdd = Infinity): boolean {
  if (!/^["“]?[A-Z0-9$]/.test(s) || !/[.?!]["”]?$/.test(s) || /\s[,.?!]|\s{2}|[.?!][A-Za-z]{2}|,,|\bi\b/.test(s)) return false;
  let prev: string | null = null, prev2: string | null = null, end = 0, odd = 0;
  for (const [i, t] of tokenize(s).entries()) {
    const w = t.text.toLowerCase().replace(/’/g, "'"), gap = s.slice(end, t.start);
    end = t.end;
    const startOfSentence = i === 0 || /[.?!]/.test(gap);
    if (/[^\s]/.test(gap)) prev = prev2 = null;
    if (!startOfSentence && /^[A-Z]/.test(t.text) && t.text !== "I" && !/^I'/.test(t.text)) { prev = prev2 = null; continue; }
    if (c.n(w) < 5) { if (startOfSentence) { prev = prev2 = null; continue; } return false; }
    if (prev && c.pair(prev, w) < minPair) return false;
    if (prev && prev2 && !c.triple(prev2, prev, w) && ++odd > maxOdd) return false;
    prev2 = prev; prev = w;
  }
  return true;
}

/** Viết hoa lại tên riêng bị gõ thường ("san diego" → "San Diego") theo cách viết của kho câu. Không đổi từ nào khác. */
export function fixCase(s: string, c: Corpus): string {
  return tokenize(s).reduceRight((x, t) => { const p = /^[a-z]+$/.test(t.text) ? c.properCase(t.text) : null; return p ? x.slice(0, t.start) + p + x.slice(t.end) : x; }, s);
}

export const words = (s: string) => tokenize(s).length;

/** Xáo xác định theo khóa: cùng đầu vào → cùng đầu ra. */
export const shuffleBy = <T>(xs: readonly T[], key: string, of: (x: T) => string): T[] => [...xs].sort((a, b) => hashString(key + of(a)) - hashString(key + of(b)) || of(a).localeCompare(of(b)));

/** Đặt đáp án vào vị trí ngẫu nhiên xác định; `why` là lý do từng lựa chọn sai. */
export function placeOptions(id: string, correct: string, wrong: readonly { t: string; why?: string }[]): { options: string[]; answer: number; why: string[] } {
  const all = shuffleBy([{ t: correct, why: "" }, ...wrong.map((w) => ({ t: w.t, why: w.why ?? "" }))], id, (x) => x.t);
  return { options: all.map((x) => x.t), answer: all.findIndex((x) => x.t === correct), why: all.map((x) => x.why) };
}

export function sentencesOf(p: string): string[] {
  return p.replace(/\s+/g, " ").split(/(?<=[.!?]["”)]?)\s+(?=["“(]?[\p{Lu}\d])/u).map((s) => s.trim()).filter(Boolean);
}

const STOP = new Set("a an the of to in on at for from by with and or but not is are was were be been being it its this that these those he she they we you i his her their our your as than which who what when where how why according passage following would could does do did has have had can will may must should there according text author".split(" "));
const stem = (w: string) => w.toLowerCase().replace(/(ing|edly|ed|es|s|ly)$/, "");
/** Câu trong bài liên quan nhất tới đáp án: trùng nhiều từ mang nghĩa với đáp án (nặng) và câu hỏi (nhẹ). */
export function evidenceOf(passage: string, question: string, answer: string): number {
  const set = (s: string) => new Set(tokenize(s).map((t) => t.text.toLowerCase()).filter((w) => !STOP.has(w)).map(stem).concat(s.match(/\d+/g) ?? []));
  const a = set(answer), q = set(question);
  let best = -1, top = 0;
  sentencesOf(passage).forEach((s, i) => {
    const w = set(s);
    let score = 0;
    for (const x of w) score += (a.has(x) ? 2 : 0) + (q.has(x) ? 1 : 0);
    if (score > top) { top = score; best = i; }
  });
  return best;
}

/** Chủ đề nặng nề không đưa vào đề luyện. */
export const HEAVY = /\b(kill\w*|cocaine|coca lea\w*|murder\w*|suicid\w*|sex\w*|rape\w*|corpse\w*|bomb\w*|terror\w*|genocid\w*|nazi\w*|hitler|massacre\w*|execut(?:ed|ion)|slave\w*|drugs?|porn\w*|nude|naked|toilet\w*|urinal\w*|dead|death\w*|die[ds]?|dying|shoot\w*|gun\w*|rifles?|pistols?|cigar\w*|smok(?:ing|es)|blood\w*|abus\w*|casualt\w*|weapon\w*|wound\w*|war|fuck\w*|shit\w*|damn\w*|ass|asshole|bitch\w*|bastard|hell|piss\w*|pee|poop\w*|fart\w*|idiots?|stupid|drunk|bra|breasts?|pregnant|virgin|prostitut\w*|hate[sd]?|cancer|racis\w*|sle(?:ep|eps|pt|eping) with)\b/i;
/** Tôn giáo, chính trị, màu da: câu lẻ tách khỏi văn cảnh dễ gây hiểu lầm, đề thi cũng tránh. */
export const DIVISIVE = /\b(christian\w*|muslim\w*|islam\w*|jews?|jewish|judaism|catholic\w*|protestant\w*|hindu\w*|atheis\w*|allah|jesus|christ|bible|quran|koran|pope|priests?|gods?|satan|devil|trump|putin|biden|obama|stalin|lenin|communis\w*|fascis\w*|socialis\w*|capitalis\w*|israel\w*|palestin\w*|zionis\w*|hamas|gaza|ukrain\w*|propaganda|invasion|occupation|skin)\b/i;
