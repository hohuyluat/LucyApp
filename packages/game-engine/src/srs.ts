import { addDays, type LocalDate } from "./dates";

export const SRS_LADDER = [1, 3, 7, 14, 30] as const;
export const MASTERED_LEVEL = 3;

export interface SrsProgress {
  level: number; // 0..4
  interval_days: number;
  /** ngày lịch local (00:00) sẽ ôn lại */
  next_review_date: LocalDate;
  wrong_count: number;
  correct_count: number;
  ease_factor: number;
  last_reviewed_date: LocalDate | null;
}

/** Từ mới vào SRS: level 0, ôn sau 1 ngày lịch (TS §4.5). */
export function enrollNewWord(today: LocalDate): SrsProgress {
  return {
    level: 0,
    interval_days: SRS_LADDER[0],
    next_review_date: addDays(today, 1),
    wrong_count: 0,
    correct_count: 0,
    ease_factor: 2.5,
    last_reviewed_date: today,
  };
}

/** Ôn đúng → lên 1 bậc (tối đa 4); sai → về bậc 0. `ease_factor` giữ nguyên. */
export function applyReview(p: SrsProgress, correct: boolean, today: LocalDate): SrsProgress {
  if (correct) {
    const level = Math.min(p.level + 1, SRS_LADDER.length - 1);
    const interval = SRS_LADDER[level]!;
    return {
      ...p,
      level,
      interval_days: interval,
      next_review_date: addDays(today, interval),
      correct_count: p.correct_count + 1,
      last_reviewed_date: today,
    };
  }
  return {
    ...p,
    level: 0,
    interval_days: SRS_LADDER[0],
    next_review_date: addDays(today, 1),
    wrong_count: p.wrong_count + 1,
    last_reviewed_date: today,
  };
}

export const isMastered = (p: Pick<SrsProgress, "level">): boolean => p.level >= MASTERED_LEVEL;

/** Gộp nhiều lần trả lời của một từ trong một chặng: sai nếu có ≥ 1 sai. */
export const wordCorrectInStage = (answers: readonly boolean[]): boolean => answers.length > 0 && answers.every(Boolean);

export const isDue = (p: Pick<SrsProgress, "next_review_date">, today: LocalDate): boolean => p.next_review_date <= today;
