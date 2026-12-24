import { randomBytes } from "node:crypto";
import { ObjectId } from "mongodb";
import { AppConfigSchema } from "@lucy/schemas";
import { z } from "zod";
import { DECOR_SLOTS, withTransaction, type Database, type ShopItemDoc } from "./db";
import { AppError } from "./errors";
import { auditLog } from "./audit";
import { credit, debit } from "./wallet";
import { consumeItem, grantItem } from "./inventory";
import { getConfig, invalidateConfig } from "./config";
import { newAdjustKey } from "./content";

export const ShopItemInput = z.object({
  sku: z.string().regex(/^[A-Z0-9_]{3,40}$/),
  type: z.enum(["OUTFIT", "FRAME", "PET", "CONSUMABLE", "DECOR"]),
  slot: z.enum(["OUTFIT", "FRAME", "PET", "NONE", ...DECOR_SLOTS]),
  name_vi: z.string().min(1).max(60),
  price_coins: z.number().int().positive(),
  min_level: z.number().int().min(1),
  rarity: z.enum(["COMMON", "RARE", "EPIC", "LEGENDARY"]),
  stackable: z.boolean().default(false),
  max_stack: z.number().int().min(1).default(1),
  asset_url: z.string().url().nullable().default(null),
  emoji: z.string().min(1).max(8).default("🎁"),
  is_active: z.boolean().default(true),
  sort: z.number().int().default(100),
});
export type ShopItemInputT = z.infer<typeof ShopItemInput>;
const SAFE_EDIT = ["name_vi", "emoji", "asset_url", "sort", "is_active", "rarity"] as const;

export async function createShopItem(db: Database, admin: ObjectId, raw: unknown) {
  const parsed = ShopItemInput.safeParse(raw);
  if (!parsed.success) throw new AppError("VALIDATION", parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));
  const item = parsed.data;
  const cfg = await getConfig(db);
  if (item.min_level > cfg.levels.max_level) throw new AppError("VALIDATION", "min_level vượt max_level");
  if (item.type === "CONSUMABLE" !== (item.slot === "NONE")) throw new AppError("VALIDATION", "Vật phẩm tiêu hao phải có slot NONE (và ngược lại)");
  if (await db.c.shop_items.findOne({ sku: item.sku })) throw new AppError("VALIDATION", "SKU đã tồn tại");
  await db.c.shop_items.insertOne(item as ShopItemDoc);
  await auditLog(db, { admin_id: admin, action: "shop.create", target: item.sku, diff: item });
}

/** US-8.7 #2: món đã có người sở hữu → KHÔNG sửa giá/loại/slot; chỉ tắt hoặc sửa hiển thị. */
export async function updateShopItem(db: Database, admin: ObjectId, sku: string, patch: Record<string, unknown>) {
  const cur = await db.c.shop_items.findOne({ sku });
  if (!cur) throw new AppError("NOT_FOUND", "Không có vật phẩm");
  const owned = (await db.c.user_inventory.countDocuments({ sku })) > 0 || (await db.c.wallet_transactions.countDocuments({ type: "SPEND_SHOP", "ref.sku": sku })) > 0;
  const keys = Object.keys(patch);
  const forbidden = keys.filter((k) => !(SAFE_EDIT as readonly string[]).includes(k));
  if (owned && forbidden.length) throw new AppError("VALIDATION", `Vật phẩm đã có người mua: không sửa ${forbidden.join(", ")} (hãy tắt và tạo SKU mới)`);
  const mergedP = ShopItemInput.safeParse({ ...cur, ...patch });
  if (!mergedP.success) throw new AppError("VALIDATION", mergedP.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));
  const merged = mergedP.data;
  const set = Object.fromEntries(keys.map((k) => [k, (merged as Record<string, unknown>)[k]]));
  await db.c.shop_items.updateOne({ sku }, { $set: set });
  await auditLog(db, { admin_id: admin, action: "shop.update", target: sku, diff: { before: Object.fromEntries(keys.map((k) => [k, (cur as unknown as Record<string, unknown>)[k]])), after: set } });
}

export const listShopItemsAdmin = (db: Database) => db.c.shop_items.find({}).sort({ sort: 1 }).toArray();

/** US-8.8 #1: tra cứu theo email — chỉ dữ liệu cần thiết cho hỗ trợ. */
export async function lookupUser(db: Database, email: string) {
  const u = await db.c.users.findOne({ email: email.trim().toLowerCase() });
  if (!u) throw new AppError("NOT_FOUND", "Không tìm thấy người dùng");
  const [tx, inv, sessions] = await Promise.all([
    db.c.wallet_transactions.find({ user_id: u._id }).sort({ created_at: -1 }).limit(50).toArray(),
    db.c.user_inventory.find({ user_id: u._id }).toArray(),
    db.c.lesson_sessions.find({ user_id: u._id }, { projection: { lesson_id: 1, status: 1, stars: 1, started_at: 1 } }).sort({ started_at: -1 }).limit(10).toArray(),
  ]);
  return {
    user: { id: String(u._id), email: u.email, display_name: u.display_name, role: u.role, level: u.level, total_xp: u.total_xp, coins: u.wallet.coins, streak: u.streak.current, created_at: u.created_at, deleted: !!u.deleted_at, locked: !!u.locked_at, toeic_target: u.toeic_target, providers: u.auth_providers },
    wallet: tx.map((t) => ({ type: t.type, amount: t.amount, balance_after: t.balance_after, key: t.idempotency_key, at: t.created_at, reason: (t.ref as { reason?: string })?.reason ?? null })),
    inventory: inv.map((i) => ({ sku: i.sku, quantity: i.quantity, equipped: i.is_equipped, via: i.acquired_via })),
    sessions: sessions.map((s) => ({ lesson_id: s.lesson_id, status: s.status, stars: s.stars, at: s.started_at })),
  };
}

const reasonOf = (r: string | undefined) => {
  const t = (r ?? "").trim();
  if (t.length < 5) throw new AppError("VALIDATION", "Bắt buộc ghi lý do (≥ 5 ký tự)");
  return t;
};

/** US-8.8 #2: ADMIN_ADJUST qua dịch vụ ví, khóa `ADJ:{admin}:{uuid}`, không cho số dư âm. */
export async function adjustCoins(db: Database, admin: ObjectId, userId: ObjectId, delta: number, reason: string) {
  const why = reasonOf(reason);
  if (!Number.isInteger(delta) || delta === 0) throw new AppError("VALIDATION", "Số Xu phải là số nguyên khác 0");
  const key = newAdjustKey(admin);
  const r = await withTransaction(db, (s) => (delta > 0 ? credit : debit)(db, s, { userId, amount: Math.abs(delta), type: "ADMIN_ADJUST", key, ref: { reason: why, admin: String(admin) } }));
  await auditLog(db, { admin_id: admin, action: "wallet.adjust", target: String(userId), diff: { delta, balance_after: r.balance_after }, reason: why });
  return r;
}

export async function adminGrantItem(db: Database, admin: ObjectId, userId: ObjectId, sku: string, reason: string) {
  const why = reasonOf(reason);
  const cfg = await getConfig(db);
  const r = await withTransaction(db, (s) => grantItem(db, s, { userId, sku, source: "ADMIN", key: newAdjustKey(admin), ref: { reason: why }, mode: "GIFT", duplicateRatio: cfg.economy.duplicate_gift_coins_ratio }));
  await auditLog(db, { admin_id: admin, action: "item.grant", target: `${userId}:${sku}`, diff: r, reason: why });
  return r;
}

export async function adminRevokeItem(db: Database, admin: ObjectId, userId: ObjectId, sku: string, reason: string) {
  const why = reasonOf(reason);
  await withTransaction(db, async (s) => {
    await consumeItem(db, s, { userId, sku, key: newAdjustKey(admin), ref: { reason: why } });
    await db.c.user_inventory.updateOne({ user_id: userId, sku, quantity: 0 }, { $set: { is_equipped: false } }, { session: s });
  });
  await auditLog(db, { admin_id: admin, action: "item.revoke", target: `${userId}:${sku}`, reason: why });
}

/** US-8.1 #2: cấp quyền admin chỉ qua CLI. */
export async function setRole(db: Database, email: string, role: "admin" | "user"): Promise<void> {
  const r = await db.c.users.updateOne({ email: email.trim().toLowerCase(), deleted_at: null }, { $set: { role } });
  if (!r.matchedCount) throw new AppError("NOT_FOUND", "Không tìm thấy người dùng");
  await auditLog(db, { admin_id: "cli", action: `role.${role}`, target: email });
}

/** Mã mời: 10 ký tự từ bảng 32 ký tự (không có 0/O/1/I) lấy từ CSPRNG → 50 bit entropy, không đoán được. */
const INVITE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const newInviteCode = () => Array.from(randomBytes(10), (b) => INVITE_ALPHABET[b % 32]).join("");

export async function createInvites(db: Database, count: number, note = ""): Promise<string[]> {
  if (!Number.isInteger(count) || count < 1 || count > 500) throw new AppError("VALIDATION", "Số mã mời phải từ 1 đến 500");
  const codes = Array.from({ length: count }, newInviteCode);
  await db.c.invites.insertMany(codes.map((code) => ({ code, used_by: null, note, created_at: new Date() })));
  await auditLog(db, { admin_id: "cli", action: "invites.create", target: `${count} mã`, reason: note || undefined });
  return codes;
}

/**
 * Đổi một cờ (`flags`) hoặc mục truy cập (`access`) trong app_config. Validate TOÀN BỘ config bằng zod trước khi ghi,
 * ghi audit (trước/sau), xóa cache của tiến trình này. Các instance khác nhận giá trị mới sau tối đa 60 giây (TTL cache).
 */
export async function setConfigValue(db: Database, section: "flags" | "access", key: string, value: boolean): Promise<{ before: boolean; after: boolean }> {
  const cfg = await getConfig(db);
  const cur = cfg[section] as Record<string, unknown>;
  if (typeof cur[key] !== "boolean") throw new AppError("VALIDATION", `Không có cờ boolean "${section}.${key}"`);
  const next = { ...cfg, [section]: { ...cfg[section], [key]: value } };
  const parsed = AppConfigSchema.safeParse(next);
  if (!parsed.success) throw new AppError("VALIDATION", "Config sau khi đổi không hợp lệ");
  await db.c.app_config.updateOne({ _id: section as never }, { $set: { values: parsed.data[section] } }, { upsert: true });
  invalidateConfig(db);
  await auditLog(db, { admin_id: "cli", action: `config.${section}`, target: key, diff: { before: cur[key], after: value } });
  return { before: cur[key] as boolean, after: value };
}

/** US-7.6 (tùy chọn, sau cờ): Top 50 theo total_xp; không lộ PII, không có người đã xóa. */
export async function leaderboard(db: Database, viewer: ObjectId) {
  const cfg = await getConfig(db);
  if (!cfg.flags.leaderboard_enabled) throw new AppError("FEATURE_DISABLED", "Bảng xếp hạng đang tắt");
  const top = await db.c.users.find({ deleted_at: null }, { projection: { display_name: 1, level: 1, total_xp: 1 } }).sort({ total_xp: -1, _id: 1 }).limit(50).toArray();
  const me = await db.c.users.findOne({ _id: viewer }, { projection: { total_xp: 1 } });
  const rank = me ? (await db.c.users.countDocuments({ deleted_at: null, total_xp: { $gt: me.total_xp } })) + 1 : null;
  const frames = await db.c.user_inventory.find({ user_id: { $in: top.map((t) => t._id) }, slot: "FRAME", is_equipped: true }).toArray();
  const frame = new Map(frames.map((f) => [String(f.user_id), f.sku]));
  return { top: top.map((t, i) => ({ rank: i + 1, display_name: t.display_name, level: t.level, total_xp: t.total_xp, frame: frame.get(String(t._id)) ?? null })), me: { rank, total_xp: me?.total_xp ?? 0 } };
}
