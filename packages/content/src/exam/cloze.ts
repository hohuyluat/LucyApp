import type { ExamItem } from "@lucy/schemas";
import { gerund, pastParticiple, pastTense, thirdPerson, tokenize } from "../inflect";
import { Corpus, DIVISIVE, HEAVY, isClean, placeOptions, sentencesOf, shuffleBy, words } from "./text";

/** Loại từ theo Wiktionary. */
export type Lexicon = ReadonlyMap<string, ReadonlySet<string>>;
export interface Blank { rule: string; start: number; end: number; answer: string; wrong: string[]; note: string; /** điều đang hỏi, để không hỏi mãi một điều; mặc định là đáp án */ focus?: string }

const MODAL = new Set(["will", "would", "can", "could", "should", "may", "might", "must", "cannot", "can't", "won't", "don't", "doesn't", "didn't", "shouldn't", "couldn't", "wouldn't"]);
const PREP_ING = new Set(["by", "without", "before", "after", "of", "for", "about", "at", "in"]);
const OBJ = new Set(["the", "a", "an", "my", "your", "his", "her", "our", "their", "this", "that", "it", "them", "him", "me", "us", "these", "those"]);
const NEXT_INF = new Set(["want", "wants", "wanted", "decided", "decide", "plan", "plans", "planned", "hope", "hopes", "hoped", "agreed", "refused", "promised", "offered", "managed", "expect", "expected", "learned", "afford"]);
const NEXT_ING = new Set(["enjoy", "enjoys", "enjoyed", "finish", "finished", "avoid", "avoids", "avoided", "mind", "suggested", "considered", "keep", "keeps", "kept", "quit"]);
const BE = new Set(["is", "are", "was", "were", "am", "be", "been"]);
const DEGREE = new Set(["very", "too", "so", "quite", "extremely"]);
const NOMINATIVE = new Set(["he", "she", "they", "we", "i"]);
/** Tính từ/động từ đi với đúng một giới từ. */
const COLLOC: Record<string, string> = {
  interested: "in", afraid: "of", proud: "of", famous: "for", responsible: "for", depends: "on", depend: "on", consists: "of", listen: "to", listening: "to", listened: "to", wait: "for", waiting: "for", waited: "for", married: "to", similar: "to", according: "to", instead: "of", belongs: "to", belong: "to", succeeded: "in", concentrate: "on", participate: "in", participated: "in", tired: "of", aware: "of", capable: "of", familiar: "with", satisfied: "with", covered: "with", filled: "with", ashamed: "of", fond: "of", rely: "on", insisted: "on", apologize: "for", apologized: "for", spite: "of", pleased: "with", surrounded: "by", graduated: "from", suffering: "from", accustomed: "to", prefer: "to", allergic: "to", jealous: "of", bored: "with", addicted: "to", late: "for", ready: "for",
};
const PREPS = ["in", "on", "at", "of", "for", "to", "with", "from", "by", "about"];
const POSS: Record<string, string[]> = { my: ["I", "me", "mine", "myself"], his: ["he", "him", "himself"], her: ["she", "hers", "herself"], our: ["we", "us", "ours", "ourselves"], their: ["they", "them", "theirs", "themselves"], its: ["it", "itself", "it's"], your: ["you", "yours", "yourself"] };

/** Danh từ chỉ người: đứng trước "who". */
const PEOPLE = new Set("man woman person people boy girl men women friend friends child children someone anyone everyone everybody somebody anybody nobody student students teacher teachers doctor doctors customer customers employee employees worker workers player players guest guests visitor visitors manager managers engineer engineers parent parents member members neighbor neighbors tourist tourists those".split(" "));
const MANY = new Set("two three four five six seven eight nine ten eleven twelve fifteen twenty thirty forty fifty several many".split(" "));
const HAVE = new Set(["have", "has", "had", "i've", "we've", "they've", "you've", "haven't", "hasn't", "hadn't"]);
const UNIT = /^(years?|months?|weeks?|days?|hours?|minutes?|decades?)$/;
const SINCE = /^(yesterday|last|childhood|then|birth|graduation|(?:mon|tues|wednes|thurs|fri|satur|sun)day|january|february|april|june|july|august|september|october|november|december)$/;
const TIME_NOUN = /^(day|night|morning|afternoon|evening|week|month|year|summer|winter|spring|autumn|weekend|time|hour|minute|second)$/;
const AGREE: Record<string, string[]> = { is: ["are", "be", "being"], was: ["were", "be", "being"], has: ["have", "having", "to have"] };

const isOnly = (lex: Lexicon, w: string, pos: string) => { const p = lex.get(w); return !!p && p.has(pos) && p.size === 1; };

/** Động từ thường gặp + bảng tra ngược từ dạng đã chia. */
export class Verbs {
  readonly base = new Set<string>();
  private readonly back = new Map<string, { v: string; kind: "s" | "ing" | "en" }>();
  constructor(readonly lex: Lexicon, corpus: Corpus, candidates: Iterable<string>) {
    for (const v of candidates) {
      // từ điển có cả nghĩa động từ hiếm của giới từ/liên từ ("to down", "to but"): không dùng
      const p = lex.get(v);
      if (!p?.has("verb") || v.length < 3 || (v !== "like" && v !== "save" && (p.has("prep") || p.has("conj")))) continue;
      const s = thirdPerson(v), ing = gerund(v), en = pastParticiple(v);
      // chỉ nhận động từ mà các dạng tự sinh đều có người dùng thật → loại dạng chia sai
      if (corpus.n(ing) < 5 || corpus.n(en) < 5 || corpus.n(s) < 3 || en === v) continue;
      this.base.add(v);
      this.back.set(s, { v, kind: "s" }); this.back.set(ing, { v, kind: "ing" });
      if (!this.back.has(en)) this.back.set(en, { v, kind: "en" });
    }
  }
  of(w: string) { return this.back.get(w) ?? null; }
  /** động từ không kiêm danh từ/tính từ: chỗ trống không thể hiểu theo cách khác */
  pure(v: string) { const p = this.lex.get(v); return !!p && !p.has("noun") && !p.has("adj"); }
}

const SUFFIX: [RegExp, string][] = [[/ily$/, "y"], [/ably$/, "able"], [/ibly$/, "ible"], [/ally$/, "al"], [/ly$/, ""]];
/** Họ từ của một trạng từ -ly: tính từ gốc + danh từ cùng gốc có thật trong từ điển. */
export function familyOf(adj: string, lex: Lexicon, corpus: Corpus): { adj: string; adv: string; noun: string } | null {
  if (!lex.get(adj)?.has("adj")) return null;
  const adv = adj.endsWith("ble") ? `${adj.slice(0, -1)}y` : /[^aeiou]y$/.test(adj) ? `${adj.slice(0, -1)}ily` : `${adj}ly`;
  if (!lex.get(adv)?.has("adv") || corpus.n(adv) < 5) return null;
  const y = /[^aeiou]y$/.test(adj) ? `${adj.slice(0, -1)}iness` : `${adj}ness`;
  const nouns = [y, adj.endsWith("e") ? `${adj.slice(0, -1)}ity` : `${adj}ity`, adj.replace(/ble$/, "bility"), adj.replace(/ent$/, "ence"), adj.replace(/ant$/, "ance"), adj.replace(/ful$/, ""), adj.replace(/ous$/, ""), adj.replace(/al$/, ""), adj.replace(/ic$/, ""), adj.replace(/ate$/, "acy")];
  const noun = nouns.find((n) => n !== adj && isOnly(lex, n, "noun") && corpus.n(n) >= 3) ?? nouns.find((n) => n !== adj && lex.get(n)?.has("noun") && !lex.get(n)!.has("adj") && !lex.get(n)!.has("adv") && corpus.n(n) >= 10);
  return noun ? { adj, adv, noun } : null;
}
const adjOfAdv = (w: string, lex: Lexicon) => SUFFIX.filter(([re]) => re.test(w)).map(([re, r]) => w.replace(re, r)).find((a) => lex.get(a)?.has("adj")) ?? null;

/** Mọi chỗ trống có ĐÚNG MỘT đáp án theo luật ngữ pháp trong một câu. */
export function blanksOf(s: string, lex: Lexicon, verbs: Verbs, corpus: Corpus): Blank[] {
  const T = tokenize(s).map((t) => ({ ...t, w: t.text.toLowerCase().replace(/’/g, "'") })), out: Blank[] = [];
  const push = (rule: string, i: number, answer: string, wrong: (string | null | undefined)[], note: string, end = i) => {
    const w = [...new Set(wrong.filter((x): x is string => !!x && x !== answer))].slice(0, 3);
    if (w.length === 3) out.push({ rule, start: T[i]!.start, end: T[end]!.end, answer, wrong: w, note });
  };
  /** vị trí gần nhất phía trước (trong `far` từ) của từ mở đầu cặp liên từ, theo sau là chữ chứ không phải dấu câu */
  const opener = (x: string, i: number, far: number) => { for (let k = i - 2; k >= Math.max(0, i - far); k--) if (T[k]!.w === x) return joined(k + 1) && !["of", "way", "side"].includes(T[k + 1]!.w); return false; };
  const plural = (x: string) => /[^s]s$/.test(x) && [x.slice(0, -1), x.replace(/es$/, ""), x.replace(/ies$/, "y")].some((b) => b !== x && lex.get(b)?.has("noun"));
  const joined = (i: number) => i > 0 && /^\s+$/.test(s.slice(T[i - 1]!.end, T[i]!.start));
  for (let i = 0; i < T.length; i++) {
    const { w, text } = T[i]!, prev = joined(i) ? T[i - 1]!.w : null, prev2 = prev && joined(i - 1) ? T[i - 2]?.w ?? null : null, next = T[i + 1] && joined(i + 1) ? T[i + 1]!.w : null;
    if (i > 0 && /^[A-Z]/.test(text)) continue; // tên riêng
    const v = verbs.of(w), up = (x: string) => (i === 0 ? x[0]!.toUpperCase() + x.slice(1) : x);
    if (prev && MODAL.has(prev) && verbs.base.has(w) && !/\?$/.test(s)) push("modal", i, w, [thirdPerson(w), gerund(w), `to ${w}`, pastTense(w)], `Sau “${prev}” dùng động từ nguyên mẫu không “to”.`);
    if (prev && ["has", "have", "had"].includes(prev) && prev2 !== "to" && v?.kind === "en" && verbs.pure(v.v) && !lex.get(w)?.has("noun")) push("perfect", i, w, [v.v, gerund(v.v), thirdPerson(v.v)], `“${prev}” + quá khứ phân từ (V3) tạo thì hoàn thành.`);
    if (prev && PREP_ING.has(prev) && v?.kind === "ing" && next && OBJ.has(next)) push("prep-ing", i, w, [v.v, thirdPerson(v.v), `to ${v.v}`, pastTense(v.v)], `Sau giới từ “${prev}” động từ phải ở dạng V-ing.`);
    if (i === 1 && prev && ["he", "she", "it"].includes(prev) && v?.kind === "s" && !lex.get(v.v)?.has("adj")) push("third-person", i, w, [v.v, gerund(v.v), `to ${v.v}`], `Chủ ngữ “${T[0]!.text}” là ngôi thứ ba số ít nên động từ thêm -s/-es.`);
    if (prev && NEXT_INF.has(prev) && w === "to" && T[i + 1] && joined(i + 1) && verbs.base.has(T[i + 1]!.w)) { const b = T[i + 1]!.w; push("to-infinitive", i, `to ${b}`, [gerund(b), thirdPerson(b), pastParticiple(b)], `Sau “${prev}” dùng “to” + động từ nguyên mẫu.`, i + 1); }
    if (prev && NEXT_ING.has(prev) && v?.kind === "ing" && verbs.pure(v.v)) push("gerund", i, w, [`to ${v.v}`, v.v, thirdPerson(v.v)], `Sau “${prev}” dùng động từ dạng V-ing.`);
    if (prev && BE.has(prev) && next === "by" && v?.kind === "en") push("passive", i, w, [v.v, gerund(v.v), thirdPerson(v.v)], `“${prev}” + V3 + “by” là câu bị động.`);
    if (prev === "to" && !NEXT_INF.has(prev2 ?? "") && !["used", "forward", "addition", "due", "prior", "according"].includes(prev2 ?? "") && verbs.base.has(w) && verbs.pure(w) && next && OBJ.has(next)) push("to-verb", i, w, [gerund(w), thirdPerson(w), pastTense(w)], "Sau “to” chỉ mục đích dùng động từ nguyên mẫu.");
    // từ loại
    const adj = /ly$/.test(w) && isOnly(lex, w, "adv") ? adjOfAdv(w, lex) : null, advFam = adj ? familyOf(adj, lex, corpus) : null;
    if (advFam && advFam.adv === w && prev && ((T.length - 1 === i && !BE.has(prev)) || (BE.has(prev) && next && (verbs.of(next)?.kind === "en" || lex.get(next)?.has("adj"))))) push("adverb", i, w, [advFam.adj, advFam.noun, `most ${advFam.adj}`], BE.has(prev) ? `Trạng từ đứng giữa “${prev}” và “${next}” để bổ nghĩa cho “${next}”.` : "Cần trạng từ để bổ nghĩa cho động từ trong câu.");
    const fam = lex.get(w)?.has("adj") ? familyOf(w, lex, corpus) : null;
    if (fam && prev && DEGREE.has(prev) && prev2 && BE.has(prev2) && (!next || ["to", "that", "and", "but", "for", "about", "of"].includes(next))) push("adjective", i, w, [fam.adv, fam.noun, `more ${w}`], `Sau “${prev2} ${prev}” cần tính từ để tả chủ ngữ.`);
    if (fam && prev && ["a", "an", "the"].includes(prev) && next && isOnly(lex, next, "noun")) push("adj-before-noun", i, w, [fam.adv, fam.noun, `more ${fam.adv}`], `Trước danh từ “${next}” cần tính từ.`);
    // đại từ sở hữu trước danh từ
    if (POSS[w] && next && isOnly(lex, next, "noun")) push("possessive", i, i === 0 ? text : w, shuffleBy(POSS[w]!, s, (x) => x).map((x) => (i === 0 ? x[0]!.toUpperCase() + x.slice(1) : x)), `Trước danh từ “${next}” cần tính từ sở hữu.`);
    // giới từ cố định: nhiễu gần như không bao giờ đi sau từ này trong kho câu
    if (prev && COLLOC[prev] === w && next && !(prev === "late" && next === "the") && corpus.pair(prev, w) >= 20) {
      const rare = shuffleBy(PREPS.filter((p) => p !== w && corpus.pair(prev, p) <= corpus.pair(prev, w) * 0.01), s, (x) => x);
      push("preposition", i, w, rare, `“${prev}” đi với giới từ “${w}”.`);
    }
    // liên từ / giới từ nối
    if (["because", "although", "though", "while", "if", "unless"].includes(w) && next && NOMINATIVE.has(next) && T.length - i > 2) {
      push("conjunction", i, up(w), shuffleBy(["because of", "despite", "during", "in spite of", "due to"], s, (x) => x).map(up), `Phía sau là một mệnh đề có chủ ngữ “${T[i + 1]!.text}” nên cần liên từ, không dùng giới từ.`);
    }
    if (w === "during" && next && ["the", "my", "his", "her", "our", "their"].includes(next) && T.length - i <= 4 && i > 0) push("during", i, w, ["while", "when", "because", "although"], "Phía sau chỉ là cụm danh từ nên cần giới từ “during”, không dùng liên từ.");
    if (["because", "despite"].includes(w)) {
      const of = w === "because", n = T[i + (of ? 2 : 1)];
      if (n && joined(i + 1) && (!of || (next === "of" && joined(i + 2))) && (["the", "a", "an", "this", "these", "those"].includes(n.w) || POSS[n.w])) push("because-of", i, up(of ? "because of" : w), (of ? ["because", "although", "while"] : ["although", "because", "even though"]).map(up), `Phía sau chỉ là cụm danh từ nên dùng “${of ? "because of" : w}”, không dùng liên từ.`, of ? i + 1 : i);
    }
    // mệnh đề quan hệ
    if (w === "who" && prev && PEOPLE.has(prev) && next && (BE.has(next) || MODAL.has(next) || ["has", "have", "had"].includes(next) || verbs.of(next)?.kind === "s")) push("relative", i, w, ["whose", "whom", "which"], `“${prev}” chỉ người và ngay sau là động từ “${next}”, nên cần đại từ làm chủ ngữ: “who”.`);
    if (w === "whose" && prev && (PEOPLE.has(prev) || isOnly(lex, prev, "noun")) && next && isOnly(lex, next, "noun")) push("relative", i, w, ["who", "whom", "which"], `“${next}” là của “${prev}”, nên dùng “whose” + danh từ.`);
    // so sánh hơn
    if (next === "than" && /er$/.test(w) && !["other", "rather", "later", "sooner", "further", "farther"].includes(w)) {
      const b = [w.replace(/ier$/, "y"), w.slice(0, -2), w.slice(0, -1), w.replace(/(.)\1er$/, "$1")].find((x) => x !== w && lex.get(x)?.has("adj") && corpus.n(x) >= 20);
      if (b) push("comparative", i, w, [b, w.replace(/er$/, "est"), `most ${b}`], `Phía sau có “than” nên dùng dạng so sánh hơn của “${b}”.`);
    }
    // cặp liên từ
    if (w === "or" && opener("either", i, 7)) push("pair", i, w, ["and", "nor", "but"], "“either … or …”: hoặc cái này, hoặc cái kia.");
    if (w === "nor" && opener("neither", i, 8)) push("pair", i, w, ["or", "and", "but"], "“neither … nor …”: không cái này, cũng không cái kia.");
    if (w === "and" && opener("both", i, 4) && T[i + 1] && joined(i + 1) && (/^[A-Z]/.test(T[i + 1]!.text) || POSS[T[i + 1]!.w] || isOnly(lex, T[i + 1]!.w, "noun") || isOnly(lex, T[i + 1]!.w, "adj"))) push("pair", i, w, ["or", "nor", "but"], "“both … and …”: cả hai.");
    // từ chỉ số lượng
    if (w === "many" && next && plural(next) && !["a", "the"].includes(prev ?? "")) push("quantifier", i, up(w), ["much", "every", "another"].map(up), `“${next}” là danh từ đếm được số nhiều nên dùng “many”.`);
    if (w === "every" && next && lex.get(next)?.has("noun") && !lex.get(next)!.has("adj") && !lex.get(next)!.has("num") && !plural(next) && !TIME_NOUN.test(next) && corpus.n(`${next}s`) >= 20) push("quantifier", i, up(w), ["many", "several", "a few"].map(up), `“${next}” là danh từ số ít nên dùng “every”; ba từ còn lại đi với danh từ số nhiều.`);
    if (w === "such" && i > 0 && (next === "a" || next === "an") && T[i + 2]) push("such-a", i, w, ["so", "very", "too"], `Trước “${next} + (tính từ) + danh từ” dùng “such”.`);
    if (w === "enough" && next === "to" && prev && lex.get(prev)?.has("adj") && prev2 && BE.has(prev2)) push("enough", i, w, ["too", "so", "very"], `“enough” đứng sau tính từ: “${prev} enough to …”.`);
    // for + khoảng thời gian, since + mốc thời gian
    if (T.slice(0, i).some((t) => HAVE.has(t.w)) && next) {
      const at = (k: number) => T[i + k]?.w ?? "";
      if (w === "for" && ((MANY.has(next) && (UNIT.test(at(2)) || UNIT.test(at(3)))) || (next === "a" && at(2) === "long" && at(3) === "time"))) push("for-since", i, w, ["since", "during", "while"], "“for” đi với khoảng thời gian, “since” đi với mốc thời gian.");
      if (w === "since" && SINCE.test(next)) push("for-since", i, w, ["ago", "while", "when"], "“since” đi với mốc thời gian, dùng với thì hoàn thành.");
    }
    if (prev === "to" && prev2 === "used" && ["he", "she", "it", "they", "we", "i", "you", "there"].includes(T[i - 3]?.w ?? "") && joined(i - 2) && verbs.base.has(w)) push("used-to", i, w, [gerund(w), pastTense(w), thirdPerson(w)], "“used to” + động từ nguyên mẫu: việc trước đây hay làm.");
    if (prev && prev2 && ["me", "him", "us", "them"].includes(prev) && ["let", "lets", "make", "makes", "made"].includes(prev2) && verbs.base.has(w) && corpus.pair("to", w) > 3 * (corpus.pair("a", w) + corpus.pair("the", w))) push("causative", i, w, [`to ${w}`, gerund(w), thirdPerson(w)], `“${prev2} + người + động từ nguyên mẫu”, không có “to”.`);
    // hòa hợp chủ ngữ – động từ
    if (w === "are" && prev === "there" && next && MANY.has(next)) push("agreement", i, w, AGREE.is!.map((x) => (x === "are" ? "is" : x)), `“${next} …” là số nhiều nên dùng “there are”.`);
    if (AGREE[w] && i >= 4 && T[i - 4]!.w === "one" && T[i - 3]!.w === "of" && prev && plural(prev) && (OBJ.has(prev2 ?? "") || POSS[prev2 ?? ""])) push("agreement", i, w, AGREE[w]!, `Chủ ngữ chính là “one” (số ít), không phải “${prev}”.`);
    if (prev === "to" && prev2 === "forward" && v?.kind === "ing") push("gerund", i, w, [v.v, pastTense(v.v), thirdPerson(v.v)], "“look forward to” + V-ing: mong được làm gì.");
  }
  return out;
}

const DET = ["a", "an", "the", "my", "your", "his", "her", "our", "their"];
/** Cụm động từ + danh từ cố định (make a decision…): đếm trong kho câu; nhiễu là động từ thường gặp KHÔNG BAO GIỜ đi với danh từ đó. */
export class VerbNoun {
  private readonly by = new Map<string, Map<string, number>>();
  private readonly verbTotal = new Map<string, number>();
  constructor(lines: Iterable<string>, private readonly verbs: Verbs, private readonly lex: Lexicon) {
    const base = (w: string) => (verbs.base.has(w) ? w : verbs.of(w)?.v ?? null);
    for (const l of lines) {
      const t = tokenize(l).map((x) => x.text.toLowerCase());
      for (let i = 0; i + 2 < t.length; i++) {
        const v = base(t[i]!);
        if (!v || !DET.includes(t[i + 1]!)) continue;
        const n = t[i + 2]!;
        if (!lex.get(n)?.has("noun")) continue;
        const m = this.by.get(n) ?? new Map<string, number>(); m.set(v, (m.get(v) ?? 0) + 1); this.by.set(n, m);
        this.verbTotal.set(v, (this.verbTotal.get(v) ?? 0) + 1);
      }
    }
  }
  blank(s: string): Blank | null {
    const T = tokenize(s).map((t) => ({ ...t, w: t.text.toLowerCase() }));
    for (let i = 1; i + 2 < T.length; i++) {
      const w = T[i]!.w, hit = this.verbs.base.has(w) ? { v: w, f: (x: string) => x } : (() => { const o = this.verbs.of(w); return o ? { v: o.v, f: o.kind === "s" ? thirdPerson : o.kind === "ing" ? gerund : null } : null; })();
      if (!hit?.f || !DET.includes(T[i + 1]!.w)) continue;
      const noun = T[i + 2]!.w, m = this.by.get(noun);
      if (!m || !isOnly(this.lex, noun, "noun")) continue;
      const total = [...m.values()].reduce((a, b) => a + b, 0), n = m.get(hit.v) ?? 0;
      if (total < 60 || n < 25 || n / total < 0.3) continue;
      const wrong = shuffleBy([...this.verbTotal].filter(([v, c]) => c >= 1500 && !m.has(v)).map(([v]) => v), s, (x) => x).slice(0, 3).map(hit.f);
      if (wrong.length < 3 || new Set(wrong).size < 3) continue;
      return { rule: "collocation", start: T[i]!.start, end: T[i]!.end, answer: T[i]!.w, wrong, focus: `${hit.v} ${noun}`, note: `“${hit.v} ${T[i + 1]!.w} ${noun}” là cụm hay đi với nhau. Ba động từ còn lại gần như không ai dùng với “${noun}”.` };
    }
    return null;
  }
}

export interface PairSentence { id: string; en: string; vi: string }
const TATOEBA = { type: "TATOEBA", license: "CC BY 2.0 FR", attribution: "Câu và bản dịch: người đóng góp Tatoeba (tatoeba.org)" };
/** mỗi luật tối đa chừng này câu: đề không dồn vào một dạng dễ */
const PER_RULE = 75;
/** Luật chỉ có vài đáp án cố định (who, either…or…): cho mỗi đáp án lặp nhiều hơn một chút. */
const FIXED = new Set(["relative", "pair", "quantifier", "such-a", "enough", "for-since", "agreement", "because-of", "during", "conjunction"]);
const keywords = (s: string) => new Set(tokenize(s).map((t) => t.text.toLowerCase()).filter((w) => w.length > 3));
/** Hai câu gần như một (Tatoeba có nhiều câu chỉ khác nhau một chữ). */
const twins = (a: ReadonlySet<string>, b: ReadonlySet<string>) => { let n = 0; for (const x of a) if (b.has(x)) n++; return n >= 3 && n / Math.min(a.size, b.size) >= 0.75; };
/** Part 5: câu do người viết + bản dịch của người; chỗ trống theo luật. Chia đều các dạng câu hỏi. */
export function buildPart5(pairs: readonly (Omit<PairSentence, "vi"> & { vi?: string })[], lex: Lexicon, verbs: Verbs, vn: VerbNoun, corpus: Corpus, limit: number): ExamItem[] {
  const by = new Map<string, { p: Omit<PairSentence, "vi"> & { vi?: string }; b: Blank }[]>(), seen = new Set<string>();
  // câu có bản dịch được xét trước
  for (const p of shuffleBy(pairs, "p5", (x) => x.id).sort((a, b) => Number(!!b.vi) - Number(!!a.vi))) {
    const n = words(p.en), key = p.en.toLowerCase();
    if (n < 6 || n > 18 || seen.has(key) || HEAVY.test(p.en) || DIVISIVE.test(p.en) || !isClean(p.en, corpus, 2, 1) || /\b(Tom|Mary|Yanni|Skura|Sami|Layla|Ziri)\b/.test(p.en) || sentencesOf(p.en).length !== 1 || /["“”]/.test(p.en)) continue;
    const c = vn.blank(p.en), all = [...(c ? [c] : []), ...blanksOf(p.en, lex, verbs, corpus)].filter((b) => (by.get(b.rule)?.length ?? 0) < PER_RULE);
    if (!all.length) continue;
    seen.add(key);
    // dạng đang ít câu nhất được ưu tiên
    const b = all.sort((x, y) => (by.get(x.rule)?.length ?? 0) - (by.get(y.rule)?.length ?? 0))[0]!;
    by.set(b.rule, [...(by.get(b.rule) ?? []), { p, b }]);
  }
  const out: ExamItem[] = [], cap = new Map<string, number>(), kept: Set<string>[] = [];
  for (let i = 0; out.length < limit && i < pairs.length; i++) for (const l of by.values()) {
    const x = l[i];
    if (!x || out.length >= limit) continue;
    const focus = `${x.b.rule}:${x.b.focus ?? x.b.answer.toLowerCase()}`, sig = keywords(x.p.en); // không hỏi mãi một điều
    if ((cap.get(focus) ?? 0) >= (x.b.focus || x.b.rule === "causative" ? 3 : FIXED.has(x.b.rule) ? 12 : 6) || kept.some((k) => twins(k, sig))) continue;
    kept.push(sig);
    cap.set(focus, (cap.get(focus) ?? 0) + 1);
    const id = `P5-${x.p.id}`;
    out.push({ id, part: 5, questions: [{ q: x.p.en.slice(0, x.b.start) + "_____" + x.p.en.slice(x.b.end), ...(x.p.vi ? { q_vi: x.p.vi } : {}), ...placeOptions(id, x.b.answer, x.b.wrong.map((t) => ({ t }))), note: x.b.note }], source: { ...TATOEBA, id: x.p.id } });
  }
  return out;
}
