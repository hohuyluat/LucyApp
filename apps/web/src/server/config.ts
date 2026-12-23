import { AppConfigSchema, DEFAULT_CONFIG, type AppConfig } from "@lucy/schemas";
import type { Database } from "./db";
import { AppError } from "./errors";

const TTL_MS = 60_000;
const cache = new WeakMap<Database, { at: number; value: AppConfig }>();

/** US-0.7: đọc app_config, validate bằng zod, cache ≤ 60 giây. Thiếu mục → dùng mặc định. */
export async function getConfig(database: Database, now = Date.now()): Promise<AppConfig> {
  const hit = cache.get(database);
  if (hit && now - hit.at >= 0 && now - hit.at < TTL_MS) return hit.value; // tuổi âm (đồng hồ lùi) = hết hạn
  const docs = await database.c.app_config.find({}).toArray();
  const merged: Record<string, unknown> = { ...DEFAULT_CONFIG };
  for (const d of docs) merged[String(d._id)] = (d as { values?: unknown }).values;
  const parsed = AppConfigSchema.safeParse(merged);
  if (!parsed.success) throw new Error(`app_config không hợp lệ: ${parsed.error.issues.map((i) => i.path.join(".") + " " + i.message).join("; ")}`);
  cache.set(database, { at: now, value: parsed.data });
  return parsed.data;
}

export function invalidateConfig(database: Database): void {
  cache.delete(database);
}

/**
 * Nạp cấu hình. `overwrite: false` chỉ thêm mục còn thiếu, KHÔNG đè giá trị đã chỉnh (cờ, đăng ký, mã mời…):
 * dùng cho `pnpm db:init` để chạy lại bao nhiêu lần cũng an toàn.
 */
export async function seedConfig(database: Database, config: AppConfig = DEFAULT_CONFIG, opts: { overwrite?: boolean } = {}): Promise<void> {
  const overwrite = opts.overwrite ?? true;
  for (const [id, values] of Object.entries(config)) {
    await database.c.app_config.updateOne({ _id: id as never }, overwrite ? { $set: { values } } : { $setOnInsert: { values } }, { upsert: true });
  }
  invalidateConfig(database);
}

/** Validator chéo (US-0.7 #5): sku trong level_rewards/starter_item phải tồn tại trong shop_items. */
export async function validateConfigAgainstCatalog(database: Database, config: AppConfig): Promise<string[]> {
  const skus = new Set((await database.c.shop_items.find({}, { projection: { sku: 1 } }).toArray()).map((i) => i.sku));
  const problems: string[] = [];
  for (const [lvl, items] of Object.entries(config.level_rewards.items)) {
    for (const s of items) if (!skus.has(s)) problems.push(`level_rewards[${lvl}] tham chiếu sku không có: ${s}`);
  }
  if (!skus.has(config.economy.starter_item)) problems.push(`starter_item không có trong danh mục: ${config.economy.starter_item}`);
  return problems;
}

export function requireFlag(config: AppConfig, flag: keyof AppConfig["flags"]): void {
  if (!config.flags[flag]) throw new AppError("FEATURE_DISABLED", `Tính năng ${flag} đang tắt`);
}
