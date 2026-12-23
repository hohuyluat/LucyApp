import { daysBetween, type LocalDate } from "./dates";

export interface StreakState {
  current: number;
  longest: number;
  last_completed_date: LocalDate | null;
  freeze_shields: number;
}

/** Streak "hiệu lực" tại ngày `today` (tính lười; TS §4.5). */
export function effectiveStreak(s: StreakState, today: LocalDate): number {
  if (!s.last_completed_date) return 0;
  const gap = daysBetween(s.last_completed_date, today);
  if (gap <= 1) return s.current;
  if (gap - 1 <= s.freeze_shields) return s.current;
  return 0;
}

export interface StreakUpdate {
  state: StreakState;
  shieldsUsed: number;
  /** mốc vừa vượt qua ở lần cập nhật này (idempotency key ở tầng ví chống cấp lại) */
  milestonesReached: number[];
  brokeStreak: boolean;
}

/** Gọi khi hoàn thành bài ở ngày `today`. */
export function onLessonCompleted(s: StreakState, today: LocalDate, milestones: readonly number[]): StreakUpdate {
  let current: number;
  let shieldsUsed = 0;
  let brokeStreak = false;
  if (!s.last_completed_date) {
    current = 1;
  } else {
    const gap = daysBetween(s.last_completed_date, today);
    if (gap <= 0) {
      current = Math.max(1, s.current); // cùng ngày: không đếm đôi
    } else if (gap === 1) {
      current = s.current + 1;
    } else {
      const missed = gap - 1;
      if (s.freeze_shields >= missed) {
        shieldsUsed = missed;
        current = s.current + 1;
      } else {
        current = 1;
        brokeStreak = true;
      }
    }
  }
  const longest = Math.max(s.longest, current);
  const milestonesReached = milestones.filter((m) => current >= m && s.current < m).sort((a, b) => a - b);
  // cùng ngày không tính lại mốc
  const sameDay = s.last_completed_date !== null && daysBetween(s.last_completed_date, today) <= 0;
  return {
    state: { current, longest, last_completed_date: sameDay ? s.last_completed_date : today, freeze_shields: s.freeze_shields - shieldsUsed },
    shieldsUsed,
    milestonesReached: sameDay ? [] : milestonesReached,
    brokeStreak,
  };
}
