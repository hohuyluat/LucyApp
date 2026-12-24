import { buildDevFixtureLessons, DEFAULT_CONFIG, DEV_FIXTURE_LICENSE, type Lesson } from "@lucy/schemas";
import type { Database } from "./db";
import { buildCatalog } from "./catalog";
import { seedConfig } from "./config";
import { ensureWorld } from "./world";

export async function seedCatalog(database: Database, cfg: typeof DEFAULT_CONFIG = DEFAULT_CONFIG, opts: { overwrite?: boolean } = {}): Promise<number> {
  const overwrite = opts.overwrite ?? true;
  const items = buildCatalog({ price: cfg.economy.shield_price_coins, max: cfg.economy.shield_max });
  for (const it of items) await database.c.shop_items.updateOne({ sku: it.sku }, overwrite ? { $set: it } : { $setOnInsert: it }, { upsert: true });
  return items.length;
}

/** Kiểm trước khi publish: nguồn DEV-FIXTURE không bao giờ được publish ở production (BR-14). */
export function assertPublishable(lesson: Lesson, nodeEnv: string): void {
  if (nodeEnv !== "production") return;
  const bad = lesson.words.some((w) => w.examples.some((e) => e.source.license === DEV_FIXTURE_LICENSE));
  if (bad) throw new Error(`Bài ${lesson.lesson_id} chứa dữ liệu DEV-FIXTURE — không được publish ở production`);
}

export async function seedDevLessons(database: Database, nodeEnv = process.env.NODE_ENV ?? "development"): Promise<number> {
  const lessons = buildDevFixtureLessons().map((l) => ({ ...l, is_published: true, curation: { status: "DRAFT" as const } }));
  for (const l of lessons) {
    assertPublishable(l, nodeEnv);
    await database.c.lessons.updateOne({ lesson_id: l.lesson_id }, { $set: l }, { upsert: true });
    for (const w of l.words) await database.c.word_bank.updateOne({ word_id: w.word_id }, { $set: { ...w, lesson_id: l.lesson_id, zone: l.zone } }, { upsert: true });
  }
  return lessons.length;
}

export async function seedAll(database: Database, opts: { overwrite?: boolean } = {}): Promise<void> {
  await seedConfig(database, DEFAULT_CONFIG, opts);
  await seedCatalog(database, DEFAULT_CONFIG, opts);
  await ensureWorld(database);
}

/** Có ít nhất một bài đã publish chưa? (để quyết định có nạp bài dev-fixture hay không) */
export const hasPublishedLessons = async (database: Database): Promise<boolean> => (await database.c.lessons.countDocuments({ is_published: true }, { limit: 1 })) > 0;
