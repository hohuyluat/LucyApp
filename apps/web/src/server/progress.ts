import type { ClientSession, ObjectId } from "mongodb";
import { applyDailyCap, levelFromXp, levelUpRewards, onLessonCompleted } from "@lucy/game-engine";
import type { AppConfig } from "@lucy/schemas";
import type { Database, UserDoc } from "./db";
import { credit, type WalletTxType } from "./wallet";
import { consumeItem, grantItem } from "./inventory";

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

export interface StudyDay { current: number; longest: number; shields_used: number; broke: boolean; milestones: { milestone: number; coins: number }[] }

/**
 * Ghi nhận "hôm nay có học" vào chuỗi ngày, TRONG transaction của người gọi. Bài học và phiên ôn tập dùng chung.
 * Cùng ngày gọi nhiều lần không đếm đôi; `refId` (phiên) là khóa chống trừ Khiên hai lần.
 */
export async function completeStudyDay(database: Database, s: ClientSession, user: UserDoc, cfg: AppConfig, p: { today: string; refId: string; now?: Date }): Promise<StudyDay> {
  const table = cfg.economy.streak_milestones;
  const upd = onLessonCompleted(user.streak, p.today, Object.keys(table).map(Number));
  const milestones: StudyDay["milestones"] = [];
  for (const m of upd.milestonesReached) {
    const coins = table[String(m)] ?? 0;
    if (coins > 0) await credit(database, s, { userId: user._id, amount: coins, type: "EARN_STREAK_MILESTONE", key: `STREAK:${user._id}:${m}`, ref: { milestone: m }, now: p.now });
    milestones.push({ milestone: m, coins });
  }
  await database.c.users.updateOne({ _id: user._id }, { $set: { streak: upd.state } }, { session: s });
  if (upd.shieldsUsed > 0) {
    // US-6.9 #3: Khiên bị trừ tự động qua consumeItem (chỉ trừ số đang có trong kho)
    const owned = (await database.c.user_inventory.findOne({ user_id: user._id, sku: "SHIELD_STREAK" }, { session: s }))?.quantity ?? 0;
    const n = Math.min(owned, upd.shieldsUsed);
    if (n > 0) await consumeItem(database, s, { userId: user._id, sku: "SHIELD_STREAK", qty: n, key: `SHIELD:${user._id}:${p.refId}`, ref: { session_id: p.refId }, now: p.now });
  }
  return { current: upd.state.current, longest: upd.state.longest, shields_used: upd.shieldsUsed, broke: upd.brokeStreak, milestones };
}

export async function trackStudyDay(database: Database, user: Pick<UserDoc, "_id" | "settings">, d: StudyDay | undefined, now?: Date): Promise<void> {
  const { track } = await import("./analytics");
  if (d?.broke) await track(database, "streak_broken", user, {}, { now });
  if (d?.shields_used) await track(database, "shield_used", user, { count: d.shields_used }, { now });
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
