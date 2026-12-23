import type { Zone } from "@lucy/schemas";
import { daysBetween, type LocalDate } from "./dates";
import { mulberry32, weightedPick } from "./prng";

export interface LessonCandidate {
  lesson_id: string;
  zone: string;
  difficulty: number;
  is_published: boolean;
  /** ngày lịch local lần chơi gần nhất của người này; null = chưa từng chơi */
  last_played_date: LocalDate | null;
}

export interface PickContext {
  level: number;
  toeic_target?: number | null;
  today: LocalDate;
  zones: readonly Zone[];
  maxLevel: number;
  /** lesson_id gần nhất, mới nhất trước */
  recentIds: readonly string[];
  zoneFilter?: string | null;
  seed: number;
  excludeRecent?: number;
}

export function unlockedZoneIds(zones: readonly Zone[], level: number, maxLevel: number): string[] {
  return zones.filter((z) => level >= maxLevel || level >= z.min_level).map((z) => z.zone_id);
}

/** Dải độ khó theo level & mục tiêu TOEIC (DEC-14). */
export function difficultyBand(level: number, toeicTarget?: number | null): [number, number] {
  let base = Math.min(5, Math.max(1, Math.ceil(level / 6)));
  if (toeicTarget != null) {
    if (toeicTarget >= 850) base = Math.min(5, base + 1);
    else if (toeicTarget <= 500) base = Math.max(1, base - 1);
  }
  return [Math.max(1, base - 1), Math.min(5, base + 1)];
}

export function lessonWeight(c: LessonCandidate, today: LocalDate): number {
  const base = c.last_played_date === null ? 3 : 1;
  const days = c.last_played_date === null ? 30 : Math.max(0, daysBetween(c.last_played_date, today));
  return base * (1 + Math.min(days, 30) / 10);
}

/**
 * Chọn bài ngẫu nhiên có trọng số (BR-01, TS §4.1).
 * Không bao giờ trả bài chưa publish. Chỉ trả `null` khi toàn kho không có bài publish nào.
 */
export function pickLesson(all: readonly LessonCandidate[], ctx: PickContext): string | null {
  const published = all.filter((l) => l.is_published);
  if (published.length === 0) return null;

  const unlocked = new Set(unlockedZoneIds(ctx.zones, ctx.level, ctx.maxLevel));
  const zoneOk = (l: LessonCandidate) => (ctx.zoneFilter ? l.zone === ctx.zoneFilter && unlocked.has(l.zone) : unlocked.has(l.zone));
  const [lo, hi] = difficultyBand(ctx.level, ctx.toeic_target);

  // Nới dần: (zone mở + dải khó) → (zone mở) → toàn bộ bài publish. Không bao giờ "hết bài".
  const tiers: LessonCandidate[][] = [
    published.filter((l) => zoneOk(l) && l.difficulty >= lo && l.difficulty <= hi),
    published.filter(zoneOk),
    published,
  ];
  const pool = tiers.find((t) => t.length > 0)!;

  // Loại N bài gần nhất, tự giảm khi kho nhỏ; luôn giữ ≥ 1 ứng viên.
  const limit = Math.min(ctx.excludeRecent ?? 5, Math.max(0, pool.length - 1));
  const recent = new Set(ctx.recentIds.slice(0, limit));
  let candidates = pool.filter((l) => !recent.has(l.lesson_id));
  if (candidates.length === 0) candidates = pool;

  const rng = mulberry32(ctx.seed);
  return weightedPick(
    candidates.map((c) => ({ item: c.lesson_id, weight: lessonWeight(c, ctx.today) })),
    rng,
  ) ?? null;
}
