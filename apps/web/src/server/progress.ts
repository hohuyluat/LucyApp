import type { ClientSession, ObjectId } from "mongodb";
import { applyDailyCap, levelFromXp, levelUpRewards } from "@lucy/game-engine";
import type { AppConfig } from "@lucy/schemas";
import type { Database, UserDoc } from "./db";
import { credit, type WalletTxType } from "./wallet";
import { grantItem } from "./inventory";

export interface Gift {
  level: number;
  coins: number;
  items: { sku: string; granted: number; refund_coins: number }[];
}

export interface AwardResult {
  xp_gained: number;
  coins_gained: number;
  coins_capped: number;
  level_before: number;
  level_after: number;
  total_xp: number;
  gifts: Gift[];
  /** Mục tiêu XP ngày: XP đã kiếm hôm nay (sau lần cộng này), mục tiêu, vừa đạt mốc chưa, Xu thưởng */
  xp_today: number;
  goal_xp: number;
  goal_reached: boolean;
  goal_coins: number;
}

/**
 * Cộng XP + Xu (đã áp trần Xu/ngày) + thưởng lên level, TRONG transaction của người gọi (US-5.4, 7.2, 7.5).
 * `user` phải là bản đọc trong cùng transaction. Quà level không tính vào trần.
 */
export async function awardProgress(
  database: Database,
  s: ClientSession,
  user: UserDoc,
  cfg: AppConfig,
  p: { xp: number; coinsRaw: number; coinType: WalletTxType; coinKey: string; today: string; ref: Record<string, unknown>; now?: Date },
): Promise<AwardResult> {
  const { c } = database;
  const sameDay = user.daily.date === p.today;
  const earnedToday = sameDay ? user.daily.coins_earned : 0;
  const xpBefore = sameDay ? (user.daily.xp_earned ?? 0) : 0;
  const xpToday = xpBefore + p.xp;
  const { granted, capped } = applyDailyCap(p.coinsRaw, earnedToday, cfg.economy.daily_coin_cap);
  if (granted > 0) await credit(database, s, { userId: user._id, amount: granted, type: p.coinType, key: p.coinKey, ref: p.ref, now: p.now });

  // Mục tiêu XP ngày: thưởng Xu đúng một lần/ngày khi VƯỢT mốc (khóa idempotent theo ngày); là quà nên không tính vào trần Xu
  const goal = cfg.economy.daily_goal_xp;
  let goalReached = false, goalCoins = 0;
  if (goal > 0 && xpBefore < goal && xpToday >= goal) {
    goalCoins = cfg.economy.daily_goal_coins;
    if (goalCoins > 0) goalReached = (await credit(database, s, { userId: user._id, amount: goalCoins, type: "EARN_DAILY_GOAL", key: `GOAL:${user._id}:${p.today}`, ref: { goal_xp: goal }, now: p.now })).applied;
    else goalReached = true;
    if (!goalReached) goalCoins = 0;
  }

  const totalXp = user.total_xp + p.xp;
  const levelBefore = user.level;
  const levelAfter = Math.max(levelBefore, levelFromXp(totalXp, cfg.levels));
  const gifts: Gift[] = [];
  for (const r of levelUpRewards(levelBefore, levelAfter, cfg.level_rewards)) {
    if (r.coins > 0) await credit(database, s, { userId: user._id, amount: r.coins, type: "EARN_LEVELUP", key: `LEVELUP:${user._id}:${r.level}`, ref: { level: r.level }, now: p.now });
    const items: Gift["items"] = [];
    for (const sku of r.items) {
      const g = await grantItem(database, s, { userId: user._id, sku, source: "LEVEL_UP", key: `LEVELUP:${user._id}:${r.level}:${sku}`, ref: { level: r.level }, mode: "GIFT", duplicateRatio: cfg.economy.duplicate_gift_coins_ratio, now: p.now });
      items.push({ sku, granted: g.granted, refund_coins: g.refund_coins });
    }
    gifts.push({ level: r.level, coins: r.coins, items });
  }
  await database.c.users.updateOne(
    { _id: user._id },
    { $inc: { total_xp: p.xp }, $set: { level: levelAfter, daily: { date: p.today, coins_earned: earnedToday + granted, xp_earned: xpToday } } },
    { session: s },
  );
  return { xp_gained: p.xp, coins_gained: granted, coins_capped: capped, level_before: levelBefore, level_after: levelAfter, total_xp: totalXp, gifts, xp_today: xpToday, goal_xp: goal, goal_reached: goalReached, goal_coins: goalCoins };
}

export type { ObjectId };

/** Ghi sự kiện sau khi transaction đã commit (lỗi ghi sự kiện không ảnh hưởng thưởng). */
export async function trackAward(database: Database, user: Pick<UserDoc, "_id" | "settings">, a: AwardResult, now?: Date): Promise<void> {
  const { track } = await import("./analytics");
  if (a.coins_capped > 0) await track(database, "coin_cap_reached", user, {}, { now });
  if (a.goal_reached) await track(database, "daily_goal_reached", user, { goal_xp: a.goal_xp }, { now });
  if (a.level_after > a.level_before) await track(database, "level_up", user, { from: a.level_before, to: a.level_after, gifts: a.gifts.reduce((n, g) => n + g.items.filter((i) => i.granted > 0).length, 0) }, { now });
  for (const g of a.gifts) for (const it of g.items) if (it.granted > 0) await track(database, "item_gifted", user, { sku: it.sku, source: "LEVEL_UP" }, { now });
}
