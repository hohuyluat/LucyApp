import type { ClientSession, ObjectId } from "mongodb";
import type { Database, ShopItemDoc } from "./db";
import { AppError } from "./errors";
import { credit } from "./wallet";

export type GrantSource = "PURCHASE" | "LEVEL_UP" | "WELCOME" | "STREAK_MILESTONE" | "ADMIN" | "EVENT";

export interface GrantOp {
  userId: ObjectId;
  sku: string;
  qty?: number;
  source: GrantSource;
  key: string;
  ref?: Record<string, unknown>;
  /** PURCHASE: trùng/đầy → ném lỗi. GIFT: quy ra Xu bồi hoàn (BR-12). */
  mode?: "GIFT" | "PURCHASE";
  duplicateRatio: number;
  now?: Date;
}
export interface GrantResult {
  applied: boolean;
  granted: number;
  refund_coins: number;
}

export const maxStackOf = (item: Pick<ShopItemDoc, "stackable" | "max_stack">): number => (item.stackable ? Math.max(1, item.max_stack) : 1);

/** US-6.13: dịch vụ duy nhất thêm vật phẩm vào kho. Gọi trong transaction. */
export async function grantItem(database: Database, session: ClientSession, op: GrantOp): Promise<GrantResult> {
  const { c } = database;
  const qty = op.qty ?? 1;
  if (!Number.isInteger(qty) || qty <= 0) throw new AppError("VALIDATION", "Số lượng không hợp lệ");

  const prior = await c.inventory_transactions.findOne({ idempotency_key: op.key }, { session });
  if (prior) return { applied: false, ...prior.result };

  const item = await c.shop_items.findOne({ sku: op.sku }, { session });
  if (!item) throw new AppError("NOT_FOUND", `Không có vật phẩm ${op.sku}`);

  const owned = await c.user_inventory.findOne({ user_id: op.userId, sku: op.sku }, { session });
  const have = owned?.quantity ?? 0;
  const room = Math.max(0, maxStackOf(item) - have);
  const granted = Math.min(qty, room);
  const overflow = qty - granted;

  if (overflow > 0 && op.mode === "PURCHASE") {
    throw new AppError(item.stackable ? "INVENTORY_FULL" : "ALREADY_OWNED", item.stackable ? "Kho đã đầy món này" : "Bạn đã sở hữu vật phẩm này");
  }

  let refund = 0;
  if (overflow > 0) {
    refund = Math.floor(item.price_coins * op.duplicateRatio) * overflow;
    if (refund > 0) {
      await credit(database, session, { userId: op.userId, amount: refund, type: "REFUND_DUPLICATE_GIFT", key: `${op.key}:refund`, ref: { sku: op.sku, ...op.ref }, now: op.now });
    }
  }
  if (granted > 0) {
    await c.user_inventory.updateOne(
      { user_id: op.userId, sku: op.sku },
      { $inc: { quantity: granted }, $setOnInsert: { slot: item.slot, is_equipped: false, acquired_at: op.now ?? new Date(), acquired_via: op.source } },
      { upsert: true, session },
    );
  }
  const result = { granted, refund_coins: refund };
  await c.inventory_transactions.insertOne(
    { user_id: op.userId, idempotency_key: op.key, sku: op.sku, delta: granted, source: op.source, ref: op.ref ?? {}, result, created_at: op.now ?? new Date() },
    { session },
  );
  return { applied: true, ...result };
}

export interface ConsumeOp {
  userId: ObjectId;
  sku: string;
  qty?: number;
  key: string;
  ref?: Record<string, unknown>;
  now?: Date;
}

/** Tiêu hao vật phẩm (Khiên…): không âm, idempotent. */
export async function consumeItem(database: Database, session: ClientSession, op: ConsumeOp): Promise<{ applied: boolean }> {
  const { c } = database;
  const qty = op.qty ?? 1;
  if (!Number.isInteger(qty) || qty <= 0) throw new AppError("VALIDATION", "Số lượng không hợp lệ");
  const prior = await c.inventory_transactions.findOne({ idempotency_key: op.key }, { session });
  if (prior) return { applied: false };
  const upd = await c.user_inventory.findOneAndUpdate({ user_id: op.userId, sku: op.sku, quantity: { $gte: qty } }, { $inc: { quantity: -qty } }, { session, returnDocument: "after" });
  if (!upd) throw new AppError("CONFLICT", "Không đủ vật phẩm để dùng");
  await c.inventory_transactions.insertOne(
    { user_id: op.userId, idempotency_key: op.key, sku: op.sku, delta: -qty, source: "CONSUME", ref: op.ref ?? {}, result: { granted: -qty, refund_coins: 0 }, created_at: op.now ?? new Date() },
    { session },
  );
  return { applied: true };
}

/** Trang bị: gỡ món cũ cùng slot rồi gắn món mới trong cùng transaction (BR-11). */
export async function equipItem(database: Database, session: ClientSession, userId: ObjectId, sku: string): Promise<void> {
  const { c } = database;
  const inv = await c.user_inventory.findOne({ user_id: userId, sku }, { session });
  if (!inv || inv.quantity < 1) throw new AppError("NOT_FOUND", "Bạn chưa sở hữu vật phẩm này");
  if (inv.slot === "NONE") throw new AppError("VALIDATION", "Vật phẩm này không thể trang bị");
  await c.user_inventory.updateMany({ user_id: userId, slot: inv.slot, is_equipped: true, sku: { $ne: sku } }, { $set: { is_equipped: false } }, { session });
  await c.user_inventory.updateOne({ user_id: userId, sku }, { $set: { is_equipped: true } }, { session });
}

export async function unequipItem(database: Database, session: ClientSession, userId: ObjectId, sku: string): Promise<void> {
  const res = await database.c.user_inventory.updateOne({ user_id: userId, sku, is_equipped: true }, { $set: { is_equipped: false } }, { session });
  if (res.matchedCount === 0) throw new AppError("NOT_FOUND", "Vật phẩm không đang được trang bị");
}
