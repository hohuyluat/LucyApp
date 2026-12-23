import type { ObjectId } from "mongodb";
import { withTransaction, type Database, type ShopItemDoc } from "./db";
import { getConfig, requireFlag } from "./config";
import { AppError } from "./errors";
import { grantItem, maxStackOf } from "./inventory";
import { debit } from "./wallet";
import { getUser } from "./users";
import { track } from "./analytics";

export type ShopStatus = "BUYABLE" | "NEED_COINS" | "LOCKED_BY_LEVEL" | "OWNED" | "MAXED";

export interface ShopEntry {
  sku: string;
  name_vi: string;
  emoji: string;
  slot: ShopItemDoc["slot"];
  rarity: ShopItemDoc["rarity"];
  price_coins: number;
  min_level: number;
  stackable: boolean;
  max_stack: number;
  quantity: number;
  is_equipped: boolean;
  status: ShopStatus;
  /** Xu còn thiếu khi status = NEED_COINS */
  missing_coins: number;
}

/** US-6.7 #1–2: danh mục + trạng thái theo người chơi. Giá luôn lấy từ DB. */
export async function listShop(database: Database, userId: ObjectId): Promise<{ coins: number; level: number; items: ShopEntry[] }> {
  const cfg = await getConfig(database);
  requireFlag(cfg, "shop_enabled");
  const user = await getUser(database, userId);
  const [items, inv] = await Promise.all([
    database.c.shop_items.find({ is_active: true }).sort({ sort: 1 }).toArray(),
    database.c.user_inventory.find({ user_id: userId }).toArray(),
  ]);
  const owned = new Map(inv.map((i) => [i.sku, i]));
  return {
    coins: user.wallet.coins,
    level: user.level,
    items: items.map((it) => {
      const o = owned.get(it.sku);
      const quantity = o?.quantity ?? 0;
      let status: ShopStatus;
      if (quantity >= maxStackOf(it)) status = it.stackable ? "MAXED" : "OWNED";
      else if (user.level < it.min_level) status = "LOCKED_BY_LEVEL";
      else if (user.wallet.coins < it.price_coins) status = "NEED_COINS";
      else status = "BUYABLE";
      return {
        sku: it.sku, name_vi: it.name_vi, emoji: it.emoji, slot: it.slot, rarity: it.rarity, price_coins: it.price_coins, min_level: it.min_level,
        stackable: it.stackable, max_stack: it.max_stack, quantity, is_equipped: o?.is_equipped ?? false, status,
        missing_coins: Math.max(0, it.price_coins - user.wallet.coins),
      };
    }),
  };
}

export interface PurchaseResult {
  sku: string;
  qty: number;
  spent: number;
  balance_after: number;
  replayed: boolean;
}

/** US-6.7 #3–4: một transaction — kiểm level, trừ Xu (SPEND_SHOP), thêm vào kho; idempotent theo `SHOP:{user}:{key}`. */
export async function purchase(
  database: Database,
  userId: ObjectId,
  body: { sku: string; qty?: number; idempotency_key: string },
  now: Date = new Date(),
): Promise<PurchaseResult> {
  const cfg = await getConfig(database);
  requireFlag(cfg, "shop_enabled");
  const qty = body.qty ?? 1;
  const key = `SHOP:${userId}:${body.idempotency_key}`;

  const out = await withTransaction(database, async (s) => {
    const { c } = database;
    const prior = await c.wallet_transactions.findOne({ idempotency_key: key }, { session: s });
    if (prior) return { sku: body.sku, qty, spent: -prior.amount, balance_after: prior.balance_after, replayed: true };

    const item = await c.shop_items.findOne({ sku: body.sku, is_active: true }, { session: s });
    if (!item) throw new AppError("NOT_FOUND", "Vật phẩm không tồn tại");
    if (!item.stackable && qty !== 1) throw new AppError("VALIDATION", "Món này chỉ mua được 1 cái");
    const user = await c.users.findOne({ _id: userId }, { session: s });
    if (!user) throw new AppError("NOT_FOUND", "Không tìm thấy người dùng");
    if (user.level < item.min_level) throw new AppError("LEVEL_TOO_LOW", `Cần đạt Lv ${item.min_level}`);

    // kiểm sở hữu trước khi trừ tiền để báo lỗi đúng
    const have = (await c.user_inventory.findOne({ user_id: userId, sku: item.sku }, { session: s }))?.quantity ?? 0;
    if (have + qty > maxStackOf(item)) throw new AppError(item.stackable ? "INVENTORY_FULL" : "ALREADY_OWNED", item.stackable ? "Kho đã đầy món này" : "Bạn đã sở hữu vật phẩm này");

    const price = item.price_coins * qty;
    const paid = await debit(database, s, { userId, amount: price, type: "SPEND_SHOP", key, ref: { sku: item.sku, qty }, now });
    await grantItem(database, s, { userId, sku: item.sku, qty, source: "PURCHASE", key, mode: "PURCHASE", duplicateRatio: cfg.economy.duplicate_gift_coins_ratio, now });
    // US-6.9: Khiên Streak cộng cả `streak.freeze_shields` trong cùng transaction (tối đa shield_max)
    if (item.sku === "SHIELD_STREAK") {
      if (user.streak.freeze_shields + qty > cfg.economy.shield_max) throw new AppError("INVENTORY_FULL", `Tối đa ${cfg.economy.shield_max} Khiên`);
      await c.users.updateOne({ _id: userId }, { $inc: { "streak.freeze_shields": qty } }, { session: s });
    }
    return { sku: item.sku, qty, spent: price, balance_after: paid.balance_after, replayed: false };
  });
  if (!out.replayed) {
    const u = await database.c.users.findOne({ _id: userId }, { projection: { settings: 1 } });
    if (u) await track(database, "purchase_completed", u, { sku: out.sku, price: out.spent }, { now });
  }
  return out;
}
