import type { ObjectId } from "mongodb";
import { addDays, effectiveStreak, levelTitle, localDate, unlockedZoneIds, xpProgress } from "@lucy/game-engine";
import type { Database } from "./db";
import { getConfig } from "./config";
import { getUser } from "./users";
import { studyStats } from "./review";

/** GET /api/me: hồ sơ, ví, level/xp, streak hiệu lực, trần Xu hôm nay, vật phẩm đang mặc. */
export async function buildMe(database: Database, userId: ObjectId, now = new Date()) {
  const [u, cfg] = await Promise.all([getUser(database, userId), getConfig(database)]);
  const today = localDate(now, u.settings.timezone);
  const prog = xpProgress(u.total_xp, cfg.levels);
  const equipped = await database.c.user_inventory.find({ user_id: userId, is_equipped: true }).toArray();
  const skus = equipped.map((e) => e.sku);
  const items = skus.length ? await database.c.shop_items.find({ sku: { $in: skus } }).toArray() : [];
  return {
    id: String(u._id),
    email: u.email,
    display_name: u.display_name,
    role: u.role,
    toeic_target: u.toeic_target,
    onboarded: !!u.onboarding.completed_at,
    wallet: { coins: u.wallet.coins },
    level: { ...prog, level: u.level, title: levelTitle(u.level, cfg.levels.titles), total_xp: u.total_xp, max_level: cfg.levels.max_level },
    streak: { current: effectiveStreak(u.streak, today), longest: u.streak.longest, shields: u.streak.freeze_shields },
    daily: {
      coins_earned: u.daily.date === today ? u.daily.coins_earned : 0,
      cap: cfg.economy.daily_coin_cap,
      xp_earned: u.daily.date === today ? (u.daily.xp_earned ?? 0) : 0,
      goal_xp: cfg.economy.daily_goal_xp,
      goal_coins: cfg.economy.daily_goal_coins,
    },
    stats: u.stats,
    settings: u.settings,
    equipped: items.map((i) => ({ sku: i.sku, emoji: i.emoji, name_vi: i.name_vi, slot: i.slot })),
    flags: cfg.flags,
    consent: { required: u.consent?.terms_version !== cfg.access.terms_version, terms_version: cfg.access.terms_version },
    auth: { has_password: !!u.password_hash },
  };
}

export async function buildZones(database: Database, userId: ObjectId) {
  const [u, cfg] = await Promise.all([getUser(database, userId), getConfig(database)]);
  const open = new Set(unlockedZoneIds(cfg.zones, u.level, cfg.levels.max_level));
  const counts = await database.c.lessons.aggregate<{ _id: string; n: number }>([{ $match: { is_published: true } }, { $group: { _id: "$zone", n: { $sum: 1 } } }]).toArray();
  const byZone = new Map(counts.map((c) => [c._id, c.n]));
  const inProgress = await database.c.lesson_sessions.findOne({ user_id: userId, status: "IN_PROGRESS" }, { projection: { zone: 1, lesson_id: 1 } });
  return {
    zones: cfg.zones.map((z) => ({ ...z, unlocked: open.has(z.zone_id), lesson_count: byZone.get(z.zone_id) ?? 0 })),
    in_progress: inProgress ? { zone: inProgress.zone, lesson_id: inProgress.lesson_id } : null,
  };
}

/**
 * GET /api/home: dữ liệu màn hình chính — 7 ngày gần nhất (ngày nào nằm trong chuỗi streak thì "done"),
 * tiến độ từng vùng (số bài khác nhau đã học xong) và bài đang dở.
 */
export async function buildHome(database: Database, userId: ObjectId, now = new Date()) {
  const [u, cfg] = await Promise.all([getUser(database, userId), getConfig(database)]);
  const today = localDate(now, u.settings.timezone);
  const streak = effectiveStreak(u.streak, today);
  const last = u.streak.last_completed_date;
  // ngày thuộc chuỗi hiện tại: last-(streak-1) … last (ngày "bù" bằng khiên cũng nằm trong khoảng này)
  const runFrom = last && streak > 0 ? addDays(last, -(streak - 1)) : null;
  const xpToday = u.daily.date === today ? (u.daily.xp_earned ?? 0) : 0;
  const week = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(today, i - 6);
    const inRun = !!(runFrom && last && date >= runFrom && date <= last);
    const dow = (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7; // 0 = Thứ hai
    return { date, dow, today: date === today, done: inRun || (date === today && xpToday > 0) };
  });
  const zones = await buildZones(database, userId);
  const played = await database.c.lesson_sessions.aggregate<{ _id: string; n: number }>([
    { $match: { user_id: userId, status: { $in: ["STAGES_DONE", "CHEST_CLAIMED"] } } },
    { $group: { _id: "$zone", lessons: { $addToSet: "$lesson_id" } } },
    { $project: { n: { $size: "$lessons" } } },
  ]).toArray();
  const playedBy = new Map(played.map((p) => [p._id, p.n]));
  const [me, study] = await Promise.all([buildMe(database, userId, now), studyStats(database, userId, now)]);
  return {
    me,
    study,
    week,
    zones: zones.zones.map((z) => ({ ...z, played: Math.min(playedBy.get(z.zone_id) ?? 0, z.lesson_count) })),
    in_progress: zones.in_progress,
    goal: { xp: me.daily.xp_earned, target: cfg.economy.daily_goal_xp, coins: cfg.economy.daily_goal_coins, done: cfg.economy.daily_goal_xp > 0 && me.daily.xp_earned >= cfg.economy.daily_goal_xp },
  };
}

export async function buildInventory(database: Database, userId: ObjectId) {
  const inv = await database.c.user_inventory.find({ user_id: userId, quantity: { $gt: 0 } }).toArray();
  const items = await database.c.shop_items.find({ sku: { $in: inv.map((i) => i.sku) } }).toArray();
  const bySku = new Map(items.map((i) => [i.sku, i]));
  return {
    items: inv.map((i) => {
      const it = bySku.get(i.sku);
      return { sku: i.sku, name_vi: it?.name_vi ?? i.sku, emoji: it?.emoji ?? "🎁", slot: i.slot, rarity: it?.rarity ?? "COMMON", quantity: i.quantity, is_equipped: i.is_equipped, source: i.acquired_via, acquired_at: i.acquired_at };
    }),
  };
}
