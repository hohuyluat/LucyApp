import type { BankWord, Word } from "@lucy/schemas";
import { mulberry32, randInt, shuffle, type Rng } from "./prng";
import type { Question, QuestionType } from "./types";

export const WORDS_PER_STAGE = 5;
export const STAGES_PER_LESSON = 3;
export const MAX_REVIEW_PER_STAGE = 2;
/**
 * Thứ tự ưu tiên khi hòa. Dữ liệu thật thường KHÔNG có ảnh/REPLY nên các loại dựng được từ chính từ vựng
 * (CLOZE, LISTEN, REVERSE, SPELL, BLOCKS, MEANING) là xương sống; REPLY/AUDIO_PICK chỉ xuất hiện khi từ có đủ dữ liệu.
 */
const ROTATION: QuestionType[] = ["CLOZE", "LISTEN", "REVERSE", "SPELL", "BLOCKS", "MEANING", "REPLY", "AUDIO_PICK"];
/** Từ ôn SRS chỉ hỏi dạng đơn giản (nhận diện) để việc ôn nhẹ nhàng. */
const REVIEW_ROTATION: QuestionType[] = ["MEANING", "REVERSE", "LISTEN"];
const BLANK = "_____";

export interface PlanLesson {
  lesson_id: string;
  words: readonly Word[];
}

export interface PlanInput {
  lesson: PlanLesson;
  /** Từ ôn SRS đã chốt vào session (đầy đủ dữ liệu), thứ tự cố định */
  reviewWords: readonly Word[];
  /** Tra cứu từ nhiễu (word_bank) */
  bank: ReadonlyMap<string, BankWord>;
  seed: number;
  stageIdx: number;
  reviewCapSession: number;
}

export function tokenizeSentence(s: string): string[] {
  return s.trim().split(/\s+/).filter(Boolean);
}

export function shuffleTokens(tokens: readonly string[], rng: Rng): string[] | null {
  if (new Set(tokens).size === 1) return null; // mọi hoán vị đều trùng
  for (let i = 0; i < 20; i++) {
    const s = shuffle(tokens, rng);
    if (s.join(" ") !== tokens.join(" ")) return s;
  }
  return null;
}

const imageKey = (w: Pick<BankWord, "image">): string | null =>
  w.image.kind === "EMOJI" ? `e:${w.image.emoji}` : w.image.kind === "PHOTO" ? `p:${w.image.url}` : null;

const imageLabel = (w: Pick<BankWord, "image">): string => (w.image.kind === "EMOJI" ? w.image.emoji : w.image.kind === "PHOTO" ? w.image.url : "");

function pickDistinct<T>(pool: readonly T[], n: number, rng: Rng): T[] {
  return shuffle(pool, rng).slice(0, n);
}

/** Nhiễu nghĩa cho MEANING: cùng pos từ distractor_ids, thiếu thì bù bằng từ khác trong bài. */
function meaningOptions(word: Word, lessonWords: readonly Word[], bank: ReadonlyMap<string, BankWord>, rng: Rng): string[] {
  const seen = new Set<string>([word.meaning_vi]);
  const distractors: string[] = [];
  const consider = (m: string | undefined) => {
    if (m && !seen.has(m) && distractors.length < 3) {
      seen.add(m);
      distractors.push(m);
    }
  };
  for (const id of word.distractor_ids) consider(bank.get(id)?.meaning_vi);
  if (distractors.length < 3) for (const w of shuffle(lessonWords, rng)) consider(w.word_id === word.word_id ? undefined : w.meaning_vi);
  return shuffle([word.meaning_vi, ...distractors], rng);
}

/** Đáp án chuẩn của câu MATCH: các cặp "en=vi" sắp xếp theo thứ tự chữ rồi nối bằng "|". Client ghép xong cũng dựng chuỗi này. */
export function canonicalMatch(pairs: readonly { en: string; vi: string }[]): string {
  return pairs.map((p) => `${p.en}=${p.vi}`).sort().join("|");
}

/** 4 lựa chọn là TỪ tiếng Anh (1 đúng + 3 nhiễu): ưu tiên cùng loại từ; loại nhiễu trùng chữ hoặc trùng nghĩa với đáp án. */
function wordOptions(w: Word, c: { lessonWords: readonly Word[]; bank: ReadonlyMap<string, BankWord>; rng: Rng }): string[] | null {
  const seenWord = new Set([w.word.toLowerCase()]);
  const seenMeaning = new Set([w.meaning_vi]);
  const pool: { word: string; pos: string; meaning_vi: string }[] = [];
  for (const id of w.distractor_ids) { const b = c.bank.get(id); if (b) pool.push(b); }
  for (const x of c.lessonWords) if (x.word_id !== w.word_id) pool.push(x);
  const ordered = [...shuffle(pool.filter((p) => p.pos === w.pos), c.rng), ...shuffle(pool.filter((p) => p.pos !== w.pos), c.rng)];
  const picked: string[] = [];
  for (const p of ordered) {
    if (seenWord.has(p.word.toLowerCase()) || seenMeaning.has(p.meaning_vi)) continue;
    seenWord.add(p.word.toLowerCase());
    seenMeaning.add(p.meaning_vi);
    picked.push(p.word);
    if (picked.length === 3) break;
  }
  return picked.length === 3 ? shuffle([w.word, ...picked], c.rng) : null;
}

type Builder = (word: Word, ctx: BuildCtx) => Omit<Question, "qid" | "stage_idx" | "is_review"> | null;
interface BuildCtx {
  lessonWords: readonly Word[];
  bank: ReadonlyMap<string, BankWord>;
  rng: Rng;
}

const builders: Record<Exclude<QuestionType, "MATCH">, Builder> = {
  REVERSE: (w, c) => {
    const options = wordOptions(w, c);
    if (!options) return null;
    return { type: "REVERSE", word_id: w.word_id, prompt: { meaning: w.meaning_vi }, options, answer: w.word, explanation: `${w.word}: ${w.meaning_vi}` };
  },
  LISTEN: (w, c) => {
    const options = wordOptions(w, c);
    if (!options) return null;
    return { type: "LISTEN", word_id: w.word_id, prompt: { word: w.word, meaning: w.meaning_vi }, options, answer: w.word, explanation: `${w.word}: ${w.meaning_vi}` };
  },
  SPELL: (w, c) => {
    if (!/^[A-Za-z]{3,10}$/.test(w.word)) return null;
    const answer = w.word.toLowerCase();
    const letters = shuffleTokens(answer.split(""), c.rng);
    if (!letters) return null;
    return { type: "SPELL", word_id: w.word_id, prompt: { meaning: w.meaning_vi, word: w.word, letters }, options: [], answer, explanation: `${w.word}: ${w.meaning_vi}` };
  },
  MEANING: (w, c) => ({
    type: "MEANING",
    word_id: w.word_id,
    prompt: { word: w.word },
    options: meaningOptions(w, c.lessonWords, c.bank, c.rng),
    answer: w.meaning_vi,
    explanation: `${w.word}: ${w.meaning_vi}`,
  }),
  CLOZE: (w, c) => {
    const cl = w.drills?.cloze;
    if (!cl || cl.sentence.split(BLANK).length !== 2) return null;
    const opts = [cl.answer, ...cl.options.distractors];
    if (new Set(opts).size !== 4) return null;
    return {
      type: "CLOZE",
      word_id: w.word_id,
      prompt: { sentence: cl.sentence, sentence_vi: w.examples.find((e) => e.id === cl.example_id)?.vi, grammar_note: cl.grammar_note ?? null },
      options: shuffle(opts, c.rng),
      answer: cl.answer,
      explanation: cl.grammar_note ?? `Đáp án: ${cl.answer}`,
    };
  },
  REPLY: (w, c) => {
    const r = w.drills?.reply;
    if (!r || r.distractors.length < 2 || r.distractors.includes(r.correct)) return null;
    const distractors = r.distractors.slice(0, 3);
    return {
      type: "REPLY",
      word_id: w.word_id,
      prompt: { question: r.question },
      options: shuffle([r.correct, ...distractors], c.rng),
      answer: r.correct,
      explanation: `Trả lời phù hợp: ${r.correct}`,
    };
  },
  AUDIO_PICK: (w, c) => {
    const key = imageKey(w);
    if (!key) return null;
    const used = new Set([key]);
    const pool: BankWord[] = [];
    for (const id of w.distractor_ids) {
      const b = c.bank.get(id);
      const k = b && imageKey(b);
      if (b && k && !used.has(k)) {
        used.add(k);
        pool.push(b);
      }
    }
    if (pool.length < 3) return null;
    const picked = pickDistinct(pool, 3, c.rng);
    const all = shuffle([w as BankWord, ...picked], c.rng);
    return {
      type: "AUDIO_PICK",
      word_id: w.word_id,
      prompt: { word: w.word },
      options: all.map((x) => x.word_id),
      option_labels: Object.fromEntries(all.map((x) => [x.word_id, imageLabel(x)])),
      answer: w.word_id,
      explanation: `${w.word}: ${w.meaning_vi}`,
    };
  },
  BLOCKS: (w, c) => {
    const ex = w.examples.find((e) => {
      const n = tokenizeSentence(e.en).length;
      return n >= 4 && n <= 12;
    });
    if (!ex) return null;
    const tokens = tokenizeSentence(ex.en);
    const shuffled = shuffleTokens(tokens, c.rng);
    if (!shuffled) return null;
    return {
      type: "BLOCKS",
      word_id: w.word_id,
      prompt: { tokens: shuffled, example_en: ex.vi, sentence_vi: ex.vi },
      options: [],
      answer: tokens.join(" "),
      explanation: `${ex.en} — ${ex.vi}`,
    };
  },
};

type WordQuestionType = Exclude<QuestionType, "MATCH">;
function candidateTypes(word: Word, ctx: BuildCtx, among: readonly WordQuestionType[]): WordQuestionType[] {
  // dùng rng riêng để việc thử không làm xô lệch dòng ngẫu nhiên chính
  const probe: BuildCtx = { ...ctx, rng: mulberry32(1) };
  return among.filter((t) => builders[t](word, probe) !== null);
}

/** Câu "Nối cặp" cuối chặng: 4–5 từ của chặng, hai cột xáo độc lập. Bỏ qua từ trùng chữ/nghĩa; <4 cặp thì không dựng. */
function buildMatch(stageWords: readonly Word[], rng: Rng): Omit<Question, "qid" | "stage_idx" | "is_review"> | null {
  const seenWord = new Set<string>(), seenMeaning = new Set<string>();
  const pairs: { en: string; vi: string }[] = [];
  for (const w of stageWords) {
    if (/[|=]/.test(w.word + w.meaning_vi)) continue; // ký tự phân cách của đáp án chuẩn
    if (seenWord.has(w.word.toLowerCase()) || seenMeaning.has(w.meaning_vi)) continue;
    seenWord.add(w.word.toLowerCase()); seenMeaning.add(w.meaning_vi);
    pairs.push({ en: w.word, vi: w.meaning_vi });
  }
  if (pairs.length < 4) return null;
  const use = pairs.slice(0, 5);
  return {
    type: "MATCH",
    word_id: stageWords[0]!.word_id,
    prompt: { left: shuffle(use.map((p) => p.en), rng), right: shuffle(use.map((p) => p.vi), rng) },
    options: [],
    answer: canonicalMatch(use),
    explanation: use.map((p) => `${p.en} = ${p.vi}`).join(" · "),
  };
}

/** Từ ôn của chặng `k` (≤ 2/chặng, tổng ≤ review_cap, không trùng từ bài này). */
export function reviewForStage(reviewWords: readonly Word[], lessonWordIds: ReadonlySet<string>, stageIdx: number, cap: number): Word[] {
  const eligible = reviewWords.filter((w) => !lessonWordIds.has(w.word_id)).slice(0, cap);
  return eligible.slice(stageIdx * MAX_REVIEW_PER_STAGE, (stageIdx + 1) * MAX_REVIEW_PER_STAGE);
}

/**
 * Kế hoạch câu hỏi của chặng `stageIdx`. Xác định theo `seed`; mỗi từ luôn có ≥ 1 câu (MEANING là đường lùi).
 * Cân bằng loại câu "ít dùng nhất trong bài" bằng cách tính lần lượt các chặng trước.
 */
export function buildStagePlan(input: PlanInput): Question[] {
  const { lesson, reviewWords, bank, seed, stageIdx } = input;
  const lessonIds = new Set(lesson.words.map((w) => w.word_id));
  const usage: Record<WordQuestionType, number> = { MEANING: 0, REVERSE: 0, LISTEN: 0, SPELL: 0, CLOZE: 0, AUDIO_PICK: 0, REPLY: 0, BLOCKS: 0 };
  let result: Question[] = [];

  for (let k = 0; k <= stageIdx; k++) {
    const rng = mulberry32(seed + k);
    const ctx: BuildCtx = { lessonWords: lesson.words, bank, rng };
    const stageWords = lesson.words.slice(k * WORDS_PER_STAGE, (k + 1) * WORDS_PER_STAGE);
    const reviews = reviewForStage(reviewWords, lessonIds, k, input.reviewCapSession);
    const entries = [...stageWords.map((w) => ({ w, review: false })), ...reviews.map((w) => ({ w, review: true }))];
    const questions: Question[] = [];

    entries.forEach(({ w, review }, i) => {
      const cands = candidateTypes(w, ctx, review ? REVIEW_ROTATION as WordQuestionType[] : ROTATION as WordQuestionType[]);
      let type: WordQuestionType = "MEANING";
      if (cands.length > 0) {
        const order = review ? REVIEW_ROTATION : ROTATION;
        // chọn loại "ít dùng nhất trong bài" để các loại câu hỏi xen kẽ đều
        const minUse = Math.min(...cands.map((t) => usage[t]));
        const tied = cands.filter((t) => usage[t] === minUse);
        // hòa → xoay vòng theo thứ tự ưu tiên, điểm bắt đầu đổi theo chặng/vị trí để mỗi chặng khác nhau
        const start = (k * 2 + i) % order.length;
        type = order.map((_, j) => order[(start + j) % order.length]!).find((t): t is WordQuestionType => (tied as QuestionType[]).includes(t))!;
      }
      let built = builders[type](w, ctx);
      if (!built) {
        type = "MEANING";
        built = builders.MEANING(w, ctx)!;
      }
      usage[type]++;
      questions.push({ ...built, qid: `${k}:${w.word_id}:${type}`, stage_idx: k, is_review: review });
    });

    // thứ tự hiển thị xáo theo seed nhưng ổn định
    result = shuffle(questions, rng);
    // chặng kết thúc bằng câu "Nối cặp" gom các từ vừa học (không tính SRS theo từ)
    const match = buildMatch(stageWords, rng);
    if (match) result.push({ ...match, qid: `${k}:${match.word_id}:MATCH`, stage_idx: k, is_review: false });
  }
  return result;
}

/**
 * Phiên ôn tập: mỗi từ đến hạn một câu. Từ càng thuộc thì dạng câu càng khó: nhận ra nghĩa → nghe và điền vào câu → tự viết ra.
 * Nhờ vậy "đã thuộc" nghĩa là dùng được từ, không chỉ nhìn quen.
 */
const REVIEW_BY_LEVEL: readonly WordQuestionType[][] = [
  ["MEANING", "REVERSE", "LISTEN"],
  ["LISTEN", "REVERSE", "CLOZE"],
  ["CLOZE", "LISTEN", "BLOCKS"],
  ["SPELL", "CLOZE", "BLOCKS"],
];
export function buildReviewPlan(input: { items: readonly { word: Word; level: number }[]; /** từ làm nhiễu thêm khi phiên quá ít từ */ fillers?: readonly Word[]; bank: ReadonlyMap<string, BankWord>; seed: number }): Question[] {
  const rng = mulberry32(input.seed);
  const ctx: BuildCtx = { lessonWords: [...input.items.map((x) => x.word), ...(input.fillers ?? [])], bank: input.bank, rng };
  const questions = input.items.map(({ word, level }, i) => {
    const order = REVIEW_BY_LEVEL[Math.min(REVIEW_BY_LEVEL.length - 1, Math.max(0, level))]!;
    const cands = candidateTypes(word, ctx, order);
    const type = order.map((_, j) => order[(i + j) % order.length]!).find((t) => cands.includes(t)) ?? "MEANING";
    return { ...(builders[type](word, ctx) ?? builders.MEANING(word, ctx)!), qid: `r:${word.word_id}:${type}`, stage_idx: 0, is_review: true };
  });
  return shuffle(questions, rng);
}

export interface GradeResult {
  perQuestion: { qid: string; correct: boolean; word_id: string; is_review: boolean; type: QuestionType }[];
  correct: number;
  total: number;
}

/** Chấm lại: qid lạ bị bỏ qua, thiếu câu → sai, trùng qid → chỉ tính lần đầu. */
export function gradeStage(plan: readonly Question[], answers: readonly { qid: string; value: string }[]): GradeResult {
  const given = new Map<string, string>();
  for (const a of answers) if (!given.has(a.qid)) given.set(a.qid, a.value);
  const perQuestion = plan.map((q) => ({
    qid: q.qid,
    word_id: q.word_id,
    is_review: q.is_review,
    type: q.type,
    correct: given.has(q.qid) && given.get(q.qid) === q.answer,
  }));
  return { perQuestion, correct: perQuestion.filter((x) => x.correct).length, total: plan.length };
}

export { randInt };
