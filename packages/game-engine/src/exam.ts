import { mulberry32, shuffle } from "./prng";

/** Luyện đề theo Part: chọn câu cho vừa số phút, xáo đáp án và chấm. Thuần TS, không biết nội dung câu hỏi. */
export const EXAM_SECTIONS = ["P1", "P2", "P3", "P4", "P5", "P6", "P7", "LISTENING", "READING"] as const;
export type ExamSection = (typeof EXAM_SECTIONS)[number];
/** Số câu của từng Part trong đề TOEIC thật (100 câu Nghe, 100 câu Đọc): bài trộn giữ đúng tỉ lệ này. */
const SHARE: Record<"LISTENING" | "READING", readonly [part: number, n: number][]> = {
  LISTENING: [[1, 6], [2, 25], [3, 39], [4, 30]],
  READING: [[5, 30], [6, 16], [7, 54]],
};
export const partsOf = (s: ExamSection): readonly [part: number, n: number][] => (s === "LISTENING" || s === "READING" ? SHARE[s] : [[Number(s[1]), 1]]);

/** Một bộ câu đi liền nhau (cùng ảnh, cùng hội thoại hoặc cùng bài đọc). */
export interface ExamSet { id: string; part: number; n: number }
export interface PickExamInput {
  section: ExamSection;
  minutes: number;
  /** giây cho mỗi câu của từng Part */
  seconds: Readonly<Record<string, number>>;
  /** số lần người học đã gặp bộ câu này */
  seen: ReadonlyMap<string, number>;
  seed: number;
}

/** Chọn bộ câu cho vừa thời gian: chưa làm trước, làm ít sau; mỗi Part ít nhất một bộ. Kho không đủ thì trả ít câu hơn. */
export function pickExam(sets: readonly ExamSet[], o: PickExamInput): ExamSet[] {
  const rng = mulberry32(o.seed), share = partsOf(o.section).filter(([p]) => sets.some((s) => s.part === p));
  const total = share.reduce((a, [, n]) => a + n, 0), sec = share.reduce((a, [p, n]) => a + n * (o.seconds[p] ?? 30), 0) / (total || 1);
  const questions = (o.minutes * 60) / (sec || 1);
  return share.flatMap(([part, n]) => {
    const want = Math.max(1, Math.round((questions * n) / total));
    const pool = shuffle(sets.filter((s) => s.part === part), rng).sort((a, b) => (o.seen.get(a.id) ?? 0) - (o.seen.get(b.id) ?? 0));
    const out: ExamSet[] = [];
    let got = 0;
    for (const s of pool) {
      if (got >= want) break;
      // bộ cuối được lố tối đa một câu; bộ đầu tiên luôn nhận
      if (out.length && got + s.n > want + 1) continue;
      out.push(s); got += s.n;
    }
    return out;
  });
}

/** Thứ tự lựa chọn mới: `order[i]` = vị trí cũ của lựa chọn đang đứng thứ i. */
export function optionOrder(n: number, seed: number): number[] {
  return shuffle(Array.from({ length: n }, (_, i) => i), mulberry32(seed));
}

export interface ExamKey { qid: string; part: number; answer: number }
export interface ExamScore { correct: number; total: number; answered: number; percent: number; parts: Record<string, { correct: number; total: number }> }
/** Chấm: câu bỏ trống, câu lạ và lựa chọn ngoài phạm vi đều tính là sai; gửi trùng thì lấy lần cuối. */
export function gradeExam(key: readonly ExamKey[], picks: ReadonlyMap<string, number | null>): ExamScore {
  const parts: ExamScore["parts"] = {};
  let correct = 0, answered = 0;
  for (const k of key) {
    const p = (parts[k.part] ??= { correct: 0, total: 0 }), v = picks.get(k.qid) ?? null;
    p.total++;
    if (v !== null) answered++;
    if (v === k.answer) { p.correct++; correct++; }
  }
  return { correct, total: key.length, answered, percent: key.length ? Math.round((correct / key.length) * 100) : 0, parts };
}
/** Ước tính điểm một phần Nghe hoặc Đọc (5–495). Quy đổi thẳng theo tỉ lệ đúng; đề thật quy đổi khác nhau theo từng kỳ. */
export const estimateScaled = (percent: number): number => Math.max(5, Math.min(495, Math.round((5 + 4.9 * percent) / 5) * 5));

/** Bài Nói/Viết cho vừa số phút; các dạng theo thứ tự trong đề thật. */
export type TaskKind = "READ_ALOUD" | "PHOTO_TALK" | "ANSWER" | "INFO" | "OPINION" | "PHOTO_SENTENCE" | "EMAIL" | "ESSAY";
export type TaskMode = "SPEAKING" | "WRITING";
const PLANS: Record<TaskMode, readonly [minutes: number, kinds: Partial<Record<TaskKind, number>>][]> = {
  SPEAKING: [[0, { READ_ALOUD: 1, PHOTO_TALK: 1, ANSWER: 2, OPINION: 1 }], [15, { READ_ALOUD: 2, PHOTO_TALK: 1, ANSWER: 3, INFO: 1, OPINION: 1 }], [20, { READ_ALOUD: 2, PHOTO_TALK: 2, ANSWER: 3, INFO: 1, OPINION: 1 }]],
  WRITING: [[0, { PHOTO_SENTENCE: 3, EMAIL: 1 }], [15, { PHOTO_SENTENCE: 5, ESSAY: 1 }], [20, { PHOTO_SENTENCE: 3, EMAIL: 1, ESSAY: 1 }]],
};
export function pickTasks<T extends { kind: TaskKind }>(tasks: readonly T[], mode: TaskMode, minutes: number, seed: number): T[] {
  const rng = mulberry32(seed), plan = PLANS[mode].filter(([m]) => m <= minutes).at(-1)![1];
  return (Object.entries(plan) as [TaskKind, number][]).flatMap(([kind, n]) => shuffle(tasks.filter((t) => t.kind === kind), rng).slice(0, n));
}
