import { ObjectId } from "mongodb";
import { localDate } from "@lucy/game-engine";
import type { Database, UserDoc } from "./db";
import { AppError } from "./errors";
import { withTransaction } from "./db";
import { getConfig } from "./config";
import { credit } from "./wallet";
import { equipItem, grantItem } from "./inventory";
import { track } from "./analytics";

export interface NewUser {
  email: string;
  password_hash: string;
  display_name: string;
  toeic_target?: number | null;
  timezone?: string;
  role?: "user" | "admin";
  now?: Date;
}

export function buildUser(n: NewUser): Omit<UserDoc, "_id"> {
  const now = n.now ?? new Date();
  return {
    email: n.email.trim().toLowerCase(),
    password_hash: n.password_hash,
    auth_providers: ["password"],
    role: n.role ?? "user",
    display_name: n.display_name,
    toeic_target: n.toeic_target ?? null,
    level: 1,
    total_xp: 0,
    wallet: { coins: 0, gems: 0 },
    daily: { date: localDate(now, n.timezone ?? "Asia/Ho_Chi_Minh"), coins_earned: 0, xp_earned: 0 },
    streak: { current: 0, longest: 0, last_completed_date: null, freeze_shields: 0 },
    stats: { lessons_completed: 0, words_learned: 0 },
    settings: { music: true, sfx: true, timezone: n.timezone ?? "Asia/Ho_Chi_Minh" },
    onboarding: { completed_at: null },
    consent: { terms_version: "1", accepted_at: now },
    subscription: null,
    created_at: now,
    deleted_at: null,
  };
}

export async function createUser(database: Database, n: NewUser): Promise<UserDoc> {
  const doc = buildUser(n);
  const res = await database.c.users.insertOne(doc as UserDoc);
  return { ...doc, _id: res.insertedId };
}

export async function getUser(database: Database, id: ObjectId | string): Promise<UserDoc> {
  const _id = typeof id === "string" ? new ObjectId(id) : id;
  const u = await database.c.users.findOne({ _id, deleted_at: null });
  if (!u) throw new AppError("NOT_FOUND", "Không tìm thấy người dùng");
  return u;
}

/** BR-15: hoàn tất onboarding → +Xu chào mừng và vật phẩm khởi đầu (tự trang bị). Idempotent. */
export async function completeOnboarding(database: Database, userId: ObjectId): Promise<{ welcome_coins: number; starter_item: string }> {
  const cfg = await getConfig(database);
  const eco = cfg.economy;
  await withTransaction(database, async (s) => {
    if (eco.welcome_coins > 0) {
      await credit(database, s, { userId, amount: eco.welcome_coins, type: "EARN_WELCOME", key: `WELCOME:${userId}` });
    }
    await grantItem(database, s, { userId, sku: eco.starter_item, source: "WELCOME", key: `WELCOME:${userId}:${eco.starter_item}`, mode: "GIFT", duplicateRatio: eco.duplicate_gift_coins_ratio });
    const has = await database.c.user_inventory.findOne({ user_id: userId, sku: eco.starter_item }, { session: s });
    if (has && !has.is_equipped) {
      const anyEquipped = await database.c.user_inventory.findOne({ user_id: userId, slot: has.slot, is_equipped: true }, { session: s });
      if (!anyEquipped) await equipItem(database, s, userId, eco.starter_item);
    }
    await database.c.users.updateOne({ _id: userId, "onboarding.completed_at": null }, { $set: { "onboarding.completed_at": new Date() } }, { session: s });
  });
  const u = await database.c.users.findOne({ _id: userId });
  if (u) await track(database, "onboarding_completed", u, {});
  return { welcome_coins: eco.welcome_coins, starter_item: eco.starter_item };
}
