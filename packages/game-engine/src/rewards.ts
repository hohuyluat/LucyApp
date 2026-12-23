import type { Economy, LevelRewards } from "@lucy/schemas";

export interface StageScore {
  correct: number;
  total: number;
  xp: number;
  /** Xu thô trước khi áp trần ngày */
  coinsRaw: number;
  /** đúng 100% (và có ít nhất 1 câu) → đã cộng thưởng hoàn hảo */
  perfect: boolean;
}

/** Điểm một chặng từ danh sách đúng/sai theo thứ tự kế hoạch (BR-04). */
export function scoreStage(correctFlags: readonly boolean[], eco: Economy): StageScore {
  let combo = 0;
  let xp = 0;
  let correct = 0;
  for (const ok of correctFlags) {
    if (ok) {
      combo++;
      correct++;
      const bonus = combo >= 3 ? Math.min(eco.combo_step * (combo - 2), eco.combo_cap) : 0;
      xp += eco.xp_per_correct + bonus;
    } else {
      combo = 0;
    }
  }
  const perfect = correctFlags.length > 0 && correct === correctFlags.length;
  return {
    correct, total: correctFlags.length, perfect,
    xp: xp + eco.stage_xp + (perfect ? eco.perfect_stage_xp : 0),
    coinsRaw: eco.stage_coins + (perfect ? eco.perfect_stage_coins : 0),
  };
}

/** Thưởng rương: nền theo độ chính xác, nhân với hệ số của loại rương đã rút (mặc định ×1). */
export function chestReward(accuracy: number, eco: Economy, mult = 1): { xp: number; coinsRaw: number } {
  const bonus = accuracy >= eco.chest_accuracy_threshold ? eco.chest_accuracy_bonus : 0;
  return { xp: Math.round(eco.chest_xp * mult), coinsRaw: Math.round((eco.chest_coins + bonus) * mult) };
}

/**
 * Rút loại rương theo trọng số. `perfect` = bài đạt ngưỡng chính xác → dùng bảng xác suất tốt hơn.
 * `rnd` ∈ [0,1) do server sinh (không để client chọn) nên người chơi không "reroll" được.
 */
export function pickChestTier<T extends { weight: number; weight_perfect: number }>(tiers: readonly T[], perfect: boolean, rnd: number): T {
  const w = (t: T) => Math.max(0, perfect ? t.weight_perfect : t.weight);
  const total = tiers.reduce((a, t) => a + w(t), 0);
  if (total <= 0) return tiers[0]!;
  let x = Math.min(0.999999, Math.max(0, rnd)) * total;
  for (const t of tiers) { x -= w(t); if (x < 0) return t; }
  return tiers[tiers.length - 1]!;
}

export function starsFor(accuracy: number, eco: Economy): 1 | 2 | 3 {
  if (accuracy >= eco.star_thresholds.three) return 3;
  if (accuracy >= eco.star_thresholds.two) return 2;
  return 1;
}

/** Áp trần Xu/ngày: trả phần được cấp và phần bị cắt. */
export function applyDailyCap(raw: number, alreadyEarnedToday: number, cap: number): { granted: number; capped: number } {
  const room = Math.max(0, cap - alreadyEarnedToday);
  const granted = Math.max(0, Math.min(raw, room));
  return { granted, capped: raw - granted };
}

export interface LevelUpReward {
  level: number;
  coins: number;
  items: string[];
}

/** Thưởng cho mọi level trong (from, to] — không bỏ sót khi nhảy nhiều level (BR-06). */
export function levelUpRewards(from: number, to: number, rewards: LevelRewards): LevelUpReward[] {
  const out: LevelUpReward[] = [];
  for (let l = from + 1; l <= to; l++) {
    const k = String(l);
    out.push({
      level: l,
      coins: rewards.coins_override[k] ?? rewards.default_coins_per_level * l,
      items: rewards.items[k] ?? [],
    });
  }
  return out;
}
