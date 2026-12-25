import type { TaskKind } from "@lucy/game-engine";
import type { TaskView } from "./exam-types";

/**
 * Thang điểm Nói/Viết, theo thang của đề thật: đa số câu 0–3, email 0–4, nêu ý kiến và bài luận 0–5; quy ra 0–200.
 * Mỗi tiêu chí 1 điểm. Tiêu chí `auto` do máy kiểm bằng luật đơn giản (không AI); còn lại người học tự đối chiếu với bài mẫu.
 */
export interface Criterion { id: string; auto: boolean }
const a = (id: string): Criterion => ({ id, auto: true }), s = (id: string): Criterion => ({ id, auto: false });
export const CRITERIA: Record<TaskKind, readonly Criterion[]> = {
  READ_ALOUD: [a("talk"), s("read_all"), s("read_like")],
  PHOTO_TALK: [a("talk"), s("photo_main"), s("full_sentence")],
  ANSWER: [a("talk"), s("on_point"), s("full_sentence")],
  INFO: [a("talk"), s("info_right"), s("full_sentence")],
  OPINION: [a("talk"), s("side"), s("reasons"), s("example"), s("flow")],
  PHOTO_SENTENCE: [a("words"), a("one_sentence"), s("photo_true")],
  EMAIL: [a("greet"), a("facts"), a("len_email"), s("grammar")],
  ESSAY: [a("len_essay"), a("paragraphs"), a("links"), s("thesis"), s("grammar")],
};
export const EMAIL_WORDS = 50, ESSAY_WORDS = 150;

/** Một lượt nói: chuẩn bị `prep` giây, nói `talk` giây (theo đề TOEIC Speaking). Bài hỏi theo bảng tách thành từng câu hỏi. */
export interface SpeakStep { task: TaskView; ask?: { q: string; a: string }; prep: number; talk: number }
const TIMES: Record<"READ_ALOUD" | "PHOTO_TALK" | "ANSWER" | "OPINION", [prep: number, talk: number]> = { READ_ALOUD: [45, 45], PHOTO_TALK: [45, 30], ANSWER: [3, 15], OPINION: [45, 60] };
export function speakSteps(tasks: readonly TaskView[]): SpeakStep[] {
  return tasks.flatMap((task): SpeakStep[] => {
    if (task.kind === "INFO") return (task.asks ?? []).map((ask, i, all) => ({ task, ask, prep: i === 0 ? 45 : 3, talk: i === all.length - 1 ? 30 : 15 }));
    const t = TIMES[task.kind as keyof typeof TIMES];
    return t ? [{ task, prep: t[0], talk: t[1] }] : [];
  });
}
/** Nói được ít nhất chừng này thời gian cho phép (câu trả lời ngắn chỉ cần ít hơn). */
export const enoughTalk = (kind: TaskKind, spoken: number, allowed: number): boolean => spoken >= allowed * (kind === "ANSWER" || kind === "INFO" ? 0.2 : 0.4);

export const wordsOf = (text: string): string[] => text.match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g) ?? [];
const stem = (w: string): string => {
  const x = w.toLowerCase().replace(/['’]s$/, "");
  const cut = /(ies|ied)$/.test(x) && x.length > 4 ? `${x.slice(0, -3)}y` : /ing$/.test(x) && x.length > 5 ? x.slice(0, -3) : /(ed|(s|x|z|ch|sh)es)$/.test(x) && x.length > 4 ? x.slice(0, -2) : /[^s]s$/.test(x) && x.length > 3 ? x.slice(0, -1) : x;
  return cut.replace(/([b-df-hj-km-np-rtvz])\1$/, "$1").replace(/e$/, "");
};
const SIGN_OFF = /(sincerely|regards|best wishes|thank you|thanks|yours (truly|faithfully)|cheers)[\s,.!]*(\n+.*)?$/i;
const LINKS = ["first", "firstly", "second", "secondly", "third", "finally", "moreover", "furthermore", "in addition", "also", "however", "on the other hand", "although", "because", "therefore", "as a result", "for example", "for instance", "such as", "in conclusion", "to sum up", "in my opinion", "while", "since"];
const has = (text: string, phrase: string) => new RegExp(`(^|[^a-z])${phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z]|$)`, "i").test(text);
/** Một thông tin được coi là có nhắc tới khi mọi chữ/số chính của nó xuất hiện trong bài. */
const mentions = (text: string, value: string) => { const got = new Set(wordsOf(text).map(stem)); return wordsOf(value).every((w) => got.has(stem(w))); };

/** Kết quả các tiêu chí máy tự kiểm của một bài viết. */
export function checkWriting(task: Pick<TaskView, "kind" | "words" | "facts">, raw: string): Record<string, boolean> {
  const text = raw.trim(), words = wordsOf(text), stems = new Set(words.map(stem));
  switch (task.kind) {
    case "PHOTO_SENTENCE": return {
      words: words.length > 0 && (task.words ?? []).every((w) => stems.has(stem(w))),
      one_sentence: words.length >= 5 && /^[A-Z]/.test(text) && /[.!?]$/.test(text) && (text.match(/[.!?]+(\s|$)/g) ?? []).length === 1,
    };
    case "EMAIL": {
      const facts = task.facts ?? [], got = facts.filter((f) => mentions(text, f.value)).length;
      return { greet: /^(dear|hi|hello|good (morning|afternoon|evening)|to whom)/i.test(text) && SIGN_OFF.test(text), facts: facts.length > 0 && got >= Math.ceil((facts.length * 2) / 3), len_email: words.length >= EMAIL_WORDS };
    }
    case "ESSAY": return { len_essay: words.length >= ESSAY_WORDS, paragraphs: text.split(/\n+/).filter((p) => wordsOf(p).length >= 5).length >= 3, links: LINKS.filter((l) => has(text, l)).length >= 3 };
    default: return {};
  }
}

export interface Scored { kind: TaskKind; passed: Record<string, boolean> }
export const scoreOf = (x: Scored): number => CRITERIA[x.kind].filter((c) => x.passed[c.id]).length;
/** Tổng quy ra thang 0–200, bội của 10 như phiếu điểm. */
export function scale200(xs: readonly Scored[]): number {
  const max = xs.reduce((n, x) => n + CRITERIA[x.kind].length, 0);
  return max ? Math.round((xs.reduce((n, x) => n + scoreOf(x), 0) / max) * 20) * 10 : 0;
}
