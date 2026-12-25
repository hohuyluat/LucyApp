import type { ExamItem, ExamTask } from "@lucy/schemas";
import type { Lexicon, Verbs } from "./cloze";
import { buildPart6 } from "./notice";
import { Corpus, DIVISIVE, evidenceOf, HEAVY, placeOptions, sentencesOf, shuffleBy, words } from "./text";

/** Một câu hỏi đọc hiểu Belebele, bản Anh và bản Việt song song (cả hai do người viết/dịch). */
export interface ReadingRow { link: string; passage: string; passage_vi: string; question: string; question_vi: string; options: string[]; options_vi: string[]; answer: number }
const SRC = { type: "BELEBELE", license: "CC BY-SA 4.0", attribution: "Belebele / FLORES-200 — Meta AI và người dịch; bài gốc" };
const sourceOf = (link: string) => ({ ...SRC, attribution: `${SRC.attribution}: ${link}` });
interface Passage { key: string; link: string; en: string; vi: string; rows: ReadingRow[] }

/** Bộ gốc còn sót dấu nháy kiểu CSV (""…""). */
const unquote = (s: string) => (/^"[\s\S]*"$/.test(s) && s.includes('""') ? s.slice(1, -1) : s).replace(/""/g, '"').replace(/\s+/g, " ").trim();
export function groupPassages(rows: readonly ReadingRow[]): Passage[] {
  const m = new Map<string, Passage>();
  for (const r of rows) {
    if (HEAVY.test([r.passage, r.question, ...r.options].join(" "))) continue;
    const p = m.get(r.passage) ?? { key: `${m.size + 1}`, link: r.link, en: unquote(r.passage), vi: unquote(r.passage_vi), rows: [] };
    p.rows.push(r); m.set(r.passage, p);
  }
  return [...m.values()];
}

function questionsOf(p: Passage, id: string): ExamItem["questions"] {
  return p.rows.map((r, k) => {
    const idx = r.options.map((t, i) => ({ t, i })), placed = placeOptions(`${id}-${k}`, r.options[r.answer]!, idx.filter((x) => x.i !== r.answer).map((x) => ({ t: x.t })));
    const vi = placed.options.map((o) => r.options_vi[r.options.indexOf(o)]!), en = sentencesOf(p.en), viS = sentencesOf(p.vi), at = evidenceOf(p.en, r.question, r.options[r.answer]!);
    const { why: _w, ...opt } = placed;
    return { q: r.question, q_vi: r.question_vi, ...opt, options_vi: vi, note: `Đáp án: ${r.options_vi[r.answer]!}${at >= 0 && en.length === viS.length ? `. Đoạn liên quan: “${viS[at]!}”` : ""}`, ...(at >= 0 ? { evidence: en[at]! } : {}) };
  }).filter((q) => new Set(q.options.map((o) => o.toLowerCase().trim())).size === 4);
}

/**
 * Chia đoạn văn cho Part 4 (nghe, đoạn ngắn), Part 6 (điền từ) và Part 7 (đọc hiểu) — mỗi đoạn chỉ dùng cho một Part.
 */
export function buildReading(rows: readonly ReadingRow[], lex: Lexicon, verbs: Verbs, corpus: Corpus, n: { part4: number; part6: number; read: number }): { items: ExamItem[]; read: ExamTask[] } {
  const all = shuffleBy(groupPassages(rows), "reading", (p) => p.en), items: ExamItem[] = [], used = new Set<string>(), read: ExamTask[] = [];
  // Part 6 trước: cần đủ 4 chỗ trống ở các câu khác nhau
  const six = buildPart6(all.filter((p) => words(p.en) >= 45 && words(p.en) <= 170).map((p) => ({ key: p.key, group: p.link, title: "", text: p.en, vi: p.vi, source: sourceOf(p.link) })), lex, verbs, corpus, n.part6);
  for (const x of six) { items.push(x); used.add(x.id.slice(3)); }
  let four = 0;
  for (const p of [...all].sort((a, b) => Number(/wikivoyage/.test(b.link)) - Number(/wikivoyage/.test(a.link)))) {
    if (four >= n.part4) break;
    if (used.has(p.key) || words(p.en) > 85 || p.rows.length < 2 || /["“”]/.test(p.en)) continue; // lời trích dẫn nhiều người nói: nghe một giọng đọc sẽ khó hiểu
    const id = `P4-${p.key}`, questions = questionsOf(p, id);
    if (questions.length < 2) continue;
    items.push({ id, part: 4, script: sentencesOf(p.en).map((t) => ({ s: four % 2 ? "M" as const : "W" as const, t })), vi: p.vi, questions, source: sourceOf(p.link) });
    used.add(p.key); four++;
  }
  for (const p of all) {
    if (used.has(p.key)) continue;
    const w = words(p.en);
    if (read.length < n.read && w >= 40 && w <= 65) { read.push({ id: `RA-${p.key}`, kind: "READ_ALOUD", prompt: p.en, prompt_vi: p.vi, samples: [], source: sourceOf(p.link) }); used.add(p.key); continue; }
    const id = `P7-${p.key}`, questions = questionsOf(p, id);
    if (questions.length) items.push({ id, part: 7, passage: p.en, vi: p.vi, questions, source: sourceOf(p.link) });
  }
  return { items, read };
}

/** Câu hỏi đời thường cho bài Nói (câu 5–7): câu hỏi do người viết trên Tatoeba, có bản dịch. */
export function buildAnswerTasks(pairs: readonly { id: string; en: string; vi: string }[], clean: (s: string) => boolean, limit: number): ExamTask[] {
  const seen = new Set<string>();
  return shuffleBy(pairs, "ans", (x) => x.id).filter((p) => {
    const n = words(p.en), k = p.en.split(" ").slice(0, 5).join(" ").toLowerCase();
    if (n < 6 || n > 14 || seen.has(k) || HEAVY.test(p.en) || DIVISIVE.test(p.en) || !/^(What|How|Where|When|Which|Do|Why)\b.*\b(you|your)\b.*\?$/.test(p.en) || /\b(this|that|it|he|she|him|her|us|guys|lie|husband|wife|too|also|so|princess|anyone|they|them|these|those|there|here|Tom|Mary|last night|yesterday|just|me|I|my)\b/.test(p.en) || !/\b(usually|like|prefer|favorite|often|want|think|enjoy|free time|live|work|study|weekend|summer|day|morning|evening|kind)\b/.test(p.en) || !clean(p.en)) return false;
    seen.add(k);
    return true;
  }).slice(0, limit).map((p) => ({ id: `AN-${p.id}`, kind: "ANSWER" as const, prompt: p.en, prompt_vi: p.vi, samples: [], source: { type: "TATOEBA", id: p.id, license: "CC BY 2.0 FR", attribution: "Câu và bản dịch: người đóng góp Tatoeba (tatoeba.org)" } }));
}

export interface ArgumentRow { topic: string; argument: string; pro: boolean; quality: number }
/** Đề nêu ý kiến hợp với người học mọi lứa tuổi (bỏ các đề chính trị/đạo đức nặng). */
export const TOPICS_OK = ["We should ban telemarketing", "We should ban the use of child actors", "Homeschooling should be banned", "We should abolish zoos", "We should abandon television", "We should subsidize space exploration", "We should subsidize student loans", "We should ban fast food", "We should stop the development of autonomous cars", "We should subsidize vocational education", "We should fight urbanization", "We should introduce compulsory voting", "We should end mandatory retirement", "We should subsidize journalism", "We should subsidize stay-at-home dads", "We should subsidize Wikipedia", "We should ban cosmetic surgery for minors", "We should limit executive compensation", "Social media brings more harm than good", "Intelligence tests bring more harm than good", "Payday loans should be banned"];
export function buildOpinionTasks(rows: readonly ArgumentRow[]): ExamTask[] {
  const by = new Map<string, ArgumentRow[]>();
  for (const r of rows) if (TOPICS_OK.includes(r.topic) && r.quality >= 0.8 && !HEAVY.test(r.argument) && words(r.argument) >= 12 && /^[A-Za-z].*[a-z.]$/.test(r.argument)) by.set(r.topic, [...(by.get(r.topic) ?? []), r]);
  return [...by].flatMap(([topic, rs], i) => {
    const top = (pro: boolean) => rs.filter((r) => r.pro === pro).sort((a, b) => b.quality - a.quality || a.argument.localeCompare(b.argument)).slice(0, 2).map((r) => { const s = r.argument.replace(/\s+/g, " ").trim(); return s[0]!.toUpperCase() + s.slice(1) + (/[.!?]$/.test(s) ? "" : "."); });
    const samples = [...top(true), ...top(false)];
    if (samples.length < 4) return [];
    const base = { prompt: `${topic}.`, samples, source: { type: "IBM_ARGQ", license: "CC BY 3.0", attribution: "IBM Debater — Argument Quality Ranking 30k (Gretz và cộng sự, 2020)" } };
    return [{ id: `OP-${i + 1}`, kind: "OPINION" as const, ...base }, { id: `ES-${i + 1}`, kind: "ESSAY" as const, ...base }];
  });
}
