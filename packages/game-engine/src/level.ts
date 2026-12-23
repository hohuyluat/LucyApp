import type { LevelsConfig } from "@lucy/schemas";

/** Ngưỡng XP tích lũy để đạt level L: base·(L−1)·L/2 (TS §4.4). */
export function threshold(level: number, curve: Pick<LevelsConfig, "base">): number {
  return (curve.base * (level - 1) * level) / 2;
}

export function levelFromXp(totalXp: number, curve: Pick<LevelsConfig, "base" | "max_level">): number {
  const xp = Math.max(0, totalXp);
  // Giải L(L−1)/2 ≤ xp/base rồi hiệu chỉnh biên bằng vòng lặp để tránh sai số số thực.
  let l = Math.floor((1 + Math.sqrt(1 + (8 * xp) / curve.base)) / 2);
  while (threshold(l + 1, curve) <= xp) l++;
  while (l > 1 && threshold(l, curve) > xp) l--;
  return Math.max(1, Math.min(curve.max_level, l));
}

export interface XpProgress {
  level: number;
  isMax: boolean;
  xpInLevel: number;
  /** XP cần để lên level kế; 0 khi MAX */
  xpForNext: number;
  /** 0..1; MAX → 1 */
  ratio: number;
}

export function xpProgress(totalXp: number, curve: Pick<LevelsConfig, "base" | "max_level">): XpProgress {
  const level = levelFromXp(totalXp, curve);
  if (level >= curve.max_level) {
    return { level, isMax: true, xpInLevel: 0, xpForNext: 0, ratio: 1 };
  }
  const start = threshold(level, curve);
  const next = threshold(level + 1, curve);
  const xpInLevel = Math.max(0, totalXp) - start;
  return { level, isMax: false, xpInLevel, xpForNext: next - start, ratio: xpInLevel / (next - start) };
}

export function levelTitle(level: number, titles: LevelsConfig["titles"]): string {
  return titles.find((t) => level >= t.from && level <= t.to)?.name ?? "";
}
