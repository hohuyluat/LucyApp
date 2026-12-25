import type { ClientSession, ObjectId } from "mongodb";
import type { Database } from "./db";
import { AppError } from "./errors";

export const WALLET_TYPES = [
  "EARN_STAGE", "EARN_CHEST", "EARN_ARCADE", "EARN_LEVELUP", "EARN_STREAK_MILESTONE", "EARN_WELCOME", "EARN_DAILY_GOAL", "EARN_LIFE", "EARN_STAMP", "EARN_REVIEW", "EARN_EXAM",
  "REFUND_DUPLICATE_GIFT", "SPEND_SHOP", "SPEND_LIFE", "ADMIN_ADJUST",
] as const;
export type WalletTxType = (typeof WALLET_TYPES)[number];

export interface WalletOp {
  userId: ObjectId;
  amount: number; // > 0
  type: WalletTxType;
  key: string;
  ref?: Record<string, unknown>;
  now?: Date;
}
export interface WalletResult {
  /** false = lời gọi trùng khóa, trả kết quả cũ */
  applied: boolean;
  balance_after: number;
}

/**
 * US-6.1 — NƠI DUY NHẤT thay đổi `users.wallet.coins`.
 * Phải gọi bên trong transaction (`session`). Mỗi biến động = 1 dòng sổ cái (amount có dấu) + $inc số dư.
 */
async function apply(database: Database, session: ClientSession, op: WalletOp, sign: 1 | -1): Promise<WalletResult> {
  if (!Number.isInteger(op.amount) || op.amount <= 0) throw new AppError("VALIDATION", "Số Xu phải là số nguyên dương");
  const { c } = database;

  const existing = await c.wallet_transactions.findOne({ idempotency_key: op.key }, { session });
  if (existing) return { applied: false, balance_after: existing.balance_after };

  const delta = sign * op.amount;
  // Điều kiện $gte nằm trong cùng lệnh update → không bao giờ âm kể cả khi đua nhau.
  const filter = sign === -1 ? { _id: op.userId, "wallet.coins": { $gte: op.amount } } : { _id: op.userId };
  const user = await c.users.findOneAndUpdate(filter, { $inc: { "wallet.coins": delta } }, { session, returnDocument: "after", projection: { wallet: 1 } });
  if (!user) {
    const exists = await c.users.findOne({ _id: op.userId }, { session, projection: { _id: 1 } });
    throw exists ? new AppError("INSUFFICIENT_FUNDS", "Không đủ Xu") : new AppError("NOT_FOUND", "Không tìm thấy người dùng");
  }
  await c.wallet_transactions.insertOne(
    {
      user_id: op.userId,
      idempotency_key: op.key,
      type: op.type,
      currency: "COINS",
      amount: delta,
      balance_after: user.wallet.coins,
      ref: op.ref ?? {},
      created_at: op.now ?? new Date(),
    },
    { session },
  );
  return { applied: true, balance_after: user.wallet.coins };
}

export const credit = (db: Database, s: ClientSession, op: WalletOp) => apply(db, s, op, 1);
export const debit = (db: Database, s: ClientSession, op: WalletOp) => apply(db, s, op, -1);

export interface Mismatch {
  user_id: string;
  wallet_coins: number;
  ledger_sum: number;
}

/** US-6.1 #4: đối soát `users.wallet.coins` = tổng sổ cái, cho mọi user. */
export async function reconcileWallets(database: Database): Promise<Mismatch[]> {
  const { c } = database;
  const sums = new Map<string, number>();
  for await (const row of c.wallet_transactions.aggregate<{ _id: ObjectId; sum: number }>([{ $group: { _id: "$user_id", sum: { $sum: "$amount" } } }])) {
    sums.set(String(row._id), row.sum);
  }
  const out: Mismatch[] = [];
  for await (const u of c.users.find({}, { projection: { wallet: 1 } })) {
    const ledger = sums.get(String(u._id)) ?? 0;
    if (u.wallet.coins !== ledger) out.push({ user_id: String(u._id), wallet_coins: u.wallet.coins, ledger_sum: ledger });
  }
  return out;
}
