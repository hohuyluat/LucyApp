import type { Word } from "@lucy/schemas";
import { mulberry32, shuffle, type Rng } from "./prng";

/**
 * Game giải trí (US-4.10): đề sinh xác định theo seed để server chấm lại được.
 * WORD: thấy nghĩa tiếng Việt → chọn từ tiếng Anh. GRAMMAR: câu khuyết → chọn dạng/từ đúng.
 */
export const ARCADE_GAMES = ["MONSTER", "RUNNER", "DELIVERY", "BEANSTALK"] as const;
export type ArcadeGame = (typeof ARCADE_GAMES)[number];

/** Số lựa chọn mỗi câu, nhịp câu ngữ pháp ("trùm") và `pace` = hệ số nới ngưỡng thưởng tốc độ (Giao hàng phải lái xe tới nơi nên lâu hơn). */
export const ARCADE_SPEC: Record<ArcadeGame, { options: number; grammarEvery: number; pace: number }> = {
  MONSTER: { options: 4, grammarEvery: 5, pace: 1 },
  RUNNER: { options: 3, grammarEvery: 4, pace: 1 },
  DELIVERY: { options: 4, grammarEvery: 5, pace: 2.5 },
  BEANSTALK: { options: 3, grammarEvery: 4, pace: 1 },
};

const BLANK = "_____";

export interface ArcadeRound {
  rid: string;
  kind: "WORD" | "GRAMMAR";
  word_id: string;
  /** WORD: nghĩa tiếng Việt; GRAMMAR: câu tiếng Anh có chỗ trống */
  prompt: string;
  options: string[];
  answer: string;
  /** nghĩa tiếng Việt của từ, dùng khi xem lại */
  meaning_vi: string;
}

function grammarRound(w: Word, n: number, rng: Rng): Pick<ArcadeRound, "kind" | "prompt" | "options" | "answer"> | null {
  const cl = w.drills?.cloze;
  if (!cl || cl.sentence.split(BLANK).length !== 2) return null;
  const wrong = [...new Set(cl.options.distractors)].filter((d) => d !== cl.answer);
  if (wrong.length < n - 1) return null;
  return { kind: "GRAMMAR", prompt: cl.sentence, options: shuffle([cl.answer, ...shuffle(wrong, rng).slice(0, n - 1)], rng), answer: cl.answer };
}

function wordRound(w: Word, pool: readonly Word[], n: number, rng: Rng): Pick<ArcadeRound, "kind" | "prompt" | "options" | "answer"> | null {
  const others = shuffle(pool.filter((x) => x.word !== w.word && x.meaning_vi !== w.meaning_vi), rng);
  // ưu tiên nhiễu cùng loại từ để không đoán được bằng ngữ pháp
  const ordered = [...others.filter((x) => x.pos === w.pos), ...others.filter((x) => x.pos !== w.pos)];
  const wrong = [...new Set(ordered.map((x) => x.word))].slice(0, n - 1);
  if (wrong.length < n - 1) return null;
  return { kind: "WORD", prompt: w.meaning_vi, options: shuffle([w.word, ...wrong], rng), answer: w.word };
}

/** Sinh `count` câu: hỏi `count` từ ĐẦU của `words` (người gọi chọn riêng cho từng người chơi), nhiễu lấy từ cả kho. Thiếu từ thì quay vòng; kho quá nhỏ → mảng rỗng. */
export function buildArcadeRounds(input: { game: ArcadeGame; words: readonly Word[]; seed: number; count: number }): ArcadeRound[] {
  const { game, words, seed, count } = input;
  const spec = ARCADE_SPEC[game];
  const rng = mulberry32(seed);
  const deck: Word[] = [];
  const targets = words.slice(0, count);
  while (targets.length > 0 && deck.length < count) deck.push(...shuffle(targets, rng));
  const out: ArcadeRound[] = [];
  deck.slice(0, count).forEach((w, i) => {
    const built = ((i + 1) % spec.grammarEvery === 0 ? grammarRound(w, spec.options, rng) : null) ?? wordRound(w, words, spec.options, rng);
    if (built) out.push({ ...built, rid: `${i}:${w.word_id}`, word_id: w.word_id, meaning_vi: w.meaning_vi });
  });
  return out;
}

/** Điểm cơ bản mỗi câu đúng; câu trùm (ngữ pháp) được gấp đôi. */
export const ARCADE_POINTS = 100;
/** Cứ chuỗi đúng chừng này câu thì được một khiên (giữ tối đa 1): đỡ lần sai kế tiếp. */
export const SHIELD_EVERY = 4;
/** Hệ số điểm theo chuỗi đúng: 1–2 câu ×1, 3–4 ×2, 5–6 ×3, từ 7 ×4. */
export const multiplierOf = (combo: number): number => Math.min(4, 1 + Math.floor(Math.max(0, combo - 1) / 2));

/** Ngôi sao hy vọng: cứ chuỗi đúng chừng này câu thì hồi 1 mạng (không quá số mạng ban đầu). */
export const HOPE_EVERY = 8;
/** Thưởng tốc độ: trả lời đúng trong ngưỡng ms được cộng thêm điểm (không nhân theo chuỗi). */
export const SPEED_TIERS: readonly [maxMs: number, bonus: number][] = [[2_000, 50], [4_000, 25]];
export const speedBonusOf = (ms: number | undefined, pace = 1): number => (ms === undefined ? 0 : SPEED_TIERS.find(([m]) => ms <= m * pace)?.[1] ?? 0);

export interface ArcadeState {
  lives: number;
  max_lives: number;
  shield: boolean;
  combo: number;
  best_combo: number;
  score: number;
  correct: number;
  played: number;
  /** số lượt đặt ngôi sao hy vọng còn lại trong ván (×2 điểm câu đó, sai mất thêm 1 mạng) */
  hope_tokens: number;
}
export interface ArcadeStep {
  state: ArcadeState;
  gained: number;
  /** điểm thưởng tốc độ trong `gained` */
  speed_bonus: number;
  shielded: boolean;
  shield_earned: boolean;
  /** vừa được hồi mạng nhờ ngôi sao hy vọng (chuỗi 8) */
  hope: boolean;
  /** đã dùng ngôi sao hy vọng đặt cược ở câu này */
  hope_placed: boolean;
}

export const arcadeBegin = (lives: number): ArcadeState => ({ lives, max_lives: lives, shield: false, combo: 0, best_combo: 0, score: 0, correct: 0, played: 0, hope_tokens: 1 });

/** Một bước chơi. Giao diện và server dùng CHUNG hàm này nên điểm hiển thị luôn khớp điểm được chấm. `ms` = thời gian trả lời (client đo, server kẹp). */
export function arcadeStep(s: ArcadeState, ok: boolean, boss: boolean, ms?: number, placeHope?: boolean, pace = 1): ArcadeStep {
  const played = s.played + 1;
  const usedHope = !!placeHope && s.hope_tokens > 0;
  const hope_tokens = usedHope ? s.hope_tokens - 1 : s.hope_tokens;
  if (!ok) {
    const baseLives = s.shield ? s.lives : s.lives - 1;
    const lives = Math.max(0, usedHope ? baseLives - 1 : baseLives);
    return { state: { ...s, played, combo: 0, shield: false, lives, hope_tokens }, gained: 0, speed_bonus: 0, shielded: s.shield, shield_earned: false, hope: false, hope_placed: usedHope };
  }
  const combo = s.combo + 1;
  const speed = speedBonusOf(ms, pace);
  const gained = ARCADE_POINTS * multiplierOf(combo) * (boss ? 2 : 1) * (usedHope ? 2 : 1) + speed;
  const earned = !s.shield && combo % SHIELD_EVERY === 0;
  const hope = combo % HOPE_EVERY === 0 && s.lives < s.max_lives;
  return {
    state: { ...s, played, combo, best_combo: Math.max(s.best_combo, combo), correct: s.correct + 1, score: s.score + gained, shield: s.shield || earned, lives: hope ? s.lives + 1 : s.lives, hope_tokens },
    gained, speed_bonus: speed, shielded: false, shield_earned: earned, hope, hope_placed: usedHope,
  };
}

export interface ArcadeGrade {
  correct: number;
  played: number;
  best_combo: number;
  lives_left: number;
  score: number;
  wrong_word_ids: string[];
}

/**
 * Chấm theo đúng thứ tự đề: hết mạng hoặc hết câu trả lời thì dừng (câu gửi thêm bị bỏ qua).
 * Hết giờ = value rỗng → tính sai. Trùng rid → chỉ tính lần đầu.
 */
export function gradeArcade(rounds: readonly ArcadeRound[], answers: readonly { rid: string; value: string; ms?: number; hope?: boolean }[], lives: number, pace = 1): ArcadeGrade {
  const given = new Map<string, { value: string; ms?: number; hope?: boolean }>();
  for (const a of answers) if (!given.has(a.rid)) given.set(a.rid, { value: a.value, ms: a.ms, hope: a.hope });
  let state = arcadeBegin(lives);
  const wrong = new Set<string>();
  for (const r of rounds) {
    const v = given.get(r.rid);
    if (v === undefined || state.lives <= 0) break;
    const ok = v.value === r.answer;
    if (!ok) wrong.add(r.word_id);
    state = arcadeStep(state, ok, r.kind === "GRAMMAR", v.ms, v.hope, pace).state;
  }
  return { correct: state.correct, played: state.played, best_combo: state.best_combo, lives_left: state.lives, score: state.score, wrong_word_ids: [...wrong] };
}
