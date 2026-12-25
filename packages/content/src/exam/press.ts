import type { ExamItem } from "@lucy/schemas";
import { tokenize } from "../inflect";
import { Corpus, DIVISIVE, HEAVY, placeOptions, sentencesOf, shuffleBy, words } from "./text";

/** OneStopQA: bài báo viết lại cho người học ở 3 trình độ; mỗi đoạn có 3 câu hỏi do người soạn theo một khuôn cố định:
 *  a = đúng; b = hiểu sai đoạn chứa đáp án; c = lấy ý ở chỗ khác trong bài; d = bài không nói. Vị trí tính theo thứ tự từ, gồm cả từ cuối. */
export interface StarcLevel { context: string; a_spans: [number, number][]; d_spans: [number, number][] }
export interface StarcParagraph { Adv: StarcLevel; Int: StarcLevel; Ele: StarcLevel; qas: { question: string; answers: string[] }[] }
export interface StarcArticle { title: string; paragraphs: StarcParagraph[] }
/** Người thật làm thử từng câu hỏi (khóa = trialKey): bao nhiêu người trả lời, bao nhiêu người chọn đúng đáp án duy nhất, và bốn lựa chọn họ thấy. */
export interface Trial { right: number; total: number; options?: string[] }
export const trialKey = (question: string) => question.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
export const PRESS_SOURCE = { type: "ONESTOP", license: "CC BY-SA 4.0", attribution: "OneStopQA — Berzak, Malmaud và Levy (2020); bài báo The Guardian do onestopenglish.com viết lại cho người học" };

const clip = (s: string, n = 12) => { const w = s.replace(/[“”"]/g, "").replace(/[.,;:–-]+$/, "").trim().split(" "); return w.length <= n ? w.join(" ") : `${w.slice(0, n).join(" ")} …`; };
const tidyOption = (s: string) => { const x = s.replace(/\s+/g, " ").trim().replace(/\.$/, ""); return x[0]!.toUpperCase() + x.slice(1); };
const straight = (s: string) => s.replace(/[“”]/g, '"').replace(/’/g, "'").replace(/\s+/g, " ").trim();
/** Bộ gốc cắt nhầm chữ cuối của những lựa chọn không có dấu chấm ("in Rwand"). Bản cho người làm thử còn nguyên thì lấy lại; không có mà nghi bị cắt → null. */
function mend(option: string, full: string | undefined, known: ReadonlySet<string>, corpus: Corpus): string | null {
  const o = tidyOption(option), f = full && straight(full), s = straight(option);
  if (f) return f.length === s.length + 1 && f.startsWith(s) && /[a-z]$/.test(f) ? o + f.at(-1)! : o;
  const last = (tokenize(o).at(-1)?.text ?? "").toLowerCase();
  if (!/^[a-z]+$/.test(last) || known.has(last)) return o;
  return corpus.n(last) < 5 || [..."abcdefghijklmnopqrstuvwxyz"].some((c) => known.has(last + c)) ? null : o;
}
/** Số lời trích dẫn trong bài. */
const quotes = (s: string) => (s.match(/“/g) ?? []).length + (s.match(/"/g) ?? []).length / 2;

function questionsOf(p: StarcParagraph, level: StarcLevel, id: string, trial: ReadonlyMap<string, Trial>, corpus: Corpus, whole: boolean): ExamItem["questions"] {
  const known = new Set(tokenize([p.Adv, p.Int, p.Ele].map((x) => x.context).join(" ")).map((t) => t.text.toLowerCase()));
  const tokens = level.context.split(/\s+/), cut = ([a, b]: [number, number]) => tokens.slice(a, b + 1).join(" ");
  // Part 4 hiện từng câu một dòng: mở đoạn chứa đáp án ra cho trọn câu
  const sentences = (span: [number, number]) => { let at = 0; return sentencesOf(level.context).filter((s) => { const from = at; at += s.split(" ").length; return from <= span[1] && at > span[0]; }).join(" "); };
  return p.qas.flatMap((q, k) => {
    const t = trial.get(trialKey(q.question)), a = level.a_spans[k], d = level.d_spans[k], options = q.answers.map((x, i) => mend(x, t?.options?.[i], known, corpus)), [right, near, other, none] = options;
    // người thật làm thử mà dưới 60% ra cùng một đáp án thì câu hỏi mơ hồ
    if (!a || !d || !right || !near || !other || !none || (t && t.total >= 3 && t.right / t.total < 0.6) || new Set(options.map((x) => x!.toLowerCase())).size < 4) return [];
    const wrong = [{ t: near, why: "Hiểu chưa đúng đoạn được tô." }, { t: other, why: `Bài có nói tới “${clip(cut(d))}” nhưng đó không phải điều được hỏi.` }, { t: none, why: "Bài không nói điều này." }];
    return [{ q: q.question.replace(/\s+/g, " ").trim(), ...placeOptions(`${id}-${k}`, right, wrong), note: "Đáp án nằm ở đoạn được tô trong bài.", evidence: whole ? sentences(a) : cut(a) }];
  });
}

/** Mỗi đoạn dùng cho đúng một Part. Part 4 lấy bản dễ, ngắn, ít lời trích dẫn (một giọng đọc vẫn theo được); còn lại vào Part 7 ở bản trung cấp, kèm tên bài. */
export function buildPress(articles: readonly StarcArticle[], trial: ReadonlyMap<string, Trial>, corpus: Corpus, limit: { part4: number; part7: number }): ExamItem[] {
  const four: ExamItem[] = [], seven: ExamItem[] = [];
  const all = articles.flatMap((a, i) => a.paragraphs.map((p, k) => ({ title: a.title.trim().replace("Planets Next", "Planet’s Next") /* lỗi gõ ở bản gốc */, p, key: `OS${i + 1}-${k + 1}` })));
  for (const { title, p, key } of shuffleBy(all, "press", (x) => x.key)) {
    const text = [p.Int.context, p.Ele.context, ...p.qas.flatMap((q) => [q.question, ...q.answers])].join(" ");
    if (HEAVY.test(text) || DIVISIVE.test(text)) continue;
    const source = { ...PRESS_SOURCE, id: key }, easy = p.Ele.context.replace(/\s+/g, " ").trim();
    if (four.length < limit.part4 && words(easy) <= 120 && quotes(easy) <= 1 && !p.qas.some((q) => /\b(paragraph|passage|text|article|author|quote|written)\b/i.test(q.question))) {
      const questions = questionsOf(p, p.Ele, `P4-${key}`, trial, corpus, true);
      if (questions.length >= 2) { four.push({ id: `P4-${key}`, part: 4, script: sentencesOf(easy).map((t) => ({ s: four.length % 2 ? "M" as const : "W" as const, t })), questions, source }); continue; }
    }
    const questions = questionsOf(p, p.Int, `P7-${key}`, trial, corpus, false);
    if (seven.length < limit.part7 && questions.length >= 2) seven.push({ id: `P7-${key}`, part: 7, passage: `${title}\n\n${p.Int.context.replace(/\s+/g, " ").trim()}`, questions, source });
  }
  return [...four, ...seven];
}
