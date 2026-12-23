import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "@lucy/schemas";
import type { Database } from "@/server/db";
import { buildCatalog, validateCatalog } from "@/server/catalog";
import { getConfig, invalidateConfig, validateConfigAgainstCatalog } from "@/server/config";
import { assertPublishable } from "@/server/seed";
import { buildDevFixtureLessons } from "@lucy/schemas";
import { dropTestDb, makeTestDb } from "./helpers";

let db: Database;
beforeAll(async () => { db = await makeTestDb(); });
afterAll(async () => { await dropTestDb(db); });

describe("app_config (US-0.7)", () => {
  it("giá trị mặc định được seed và đọc lại đúng", async () => {
    expect(await getConfig(db)).toEqual(DEFAULT_CONFIG);
  });
  it("cache ≤ 60 giây; đổi config có hiệu lực sau khi hết cache, không cần restart", async () => {
    const t0 = 1_000_000;
    await getConfig(db, t0);
    await db.c.app_config.updateOne({ _id: "economy" as never }, { $set: { "values.daily_coin_cap": 999 } });
    expect((await getConfig(db, t0 + 30_000)).economy.daily_coin_cap).toBe(200); // còn cache
    expect((await getConfig(db, t0 + 61_000)).economy.daily_coin_cap).toBe(999); // hết hạn → đọc lại
    await db.c.app_config.updateOne({ _id: "economy" as never }, { $set: { "values.daily_coin_cap": 200 } });
    invalidateConfig(db);
  });
  it("config sai kiểu bị từ chối khi đọc (zod)", async () => {
    await db.c.app_config.updateOne({ _id: "levels" as never }, { $set: { "values.max_level": "ba mươi" } });
    invalidateConfig(db);
    await expect(getConfig(db)).rejects.toThrow(/app_config không hợp lệ/);
    await db.c.app_config.updateOne({ _id: "levels" as never }, { $set: { "values.max_level": 30 } });
    invalidateConfig(db);
  });
  it("validator chéo: sku trong level_rewards/starter_item phải có trong danh mục", async () => {
    expect(await validateConfigAgainstCatalog(db, DEFAULT_CONFIG)).toEqual([]);
    const bad = { ...DEFAULT_CONFIG, economy: { ...DEFAULT_CONFIG.economy, starter_item: "NOPE" }, level_rewards: { ...DEFAULT_CONFIG.level_rewards, items: { "5": ["GHOST"] } } };
    const problems = await validateConfigAgainstCatalog(db, bad);
    expect(problems).toHaveLength(2);
  });
});

describe("danh mục vật phẩm (US-6.14)", () => {
  const items = buildCatalog();
  it("≥ 20 món, sku duy nhất, giá > 0, min_level ≤ max_level", () => {
    expect(items.length).toBeGreaterThanOrEqual(20);
    expect(validateCatalog(items, DEFAULT_CONFIG.levels.max_level)).toEqual([]);
  });
  it("≥ 3 món giá ≤ 150 Xu mua được ngay ngày đầu (Lv1)", () => {
    expect(items.filter((i) => i.is_active && i.price_coins <= 150 && i.min_level === 1).length).toBeGreaterThanOrEqual(3);
  });
  it("validator bắt sku trùng / giá ≤ 0 / level vượt trần", () => {
    const bad = [...items, { ...items[0]!, price_coins: 0 }, { ...items[1]!, min_level: 99 }];
    expect(validateCatalog(bad, 30).map((p) => p.problem).sort()).toEqual(["giá phải > 0", "min_level vượt max_level", "sku trùng", "sku trùng"].sort());
  });
});

describe("nội dung dev-fixture", () => {
  it("không bao giờ publish được ở production", () => {
    const l = buildDevFixtureLessons()[0]!;
    expect(() => assertPublishable(l, "production")).toThrow(/DEV-FIXTURE/);
    expect(() => assertPublishable(l, "development")).not.toThrow();
  });
});

describe("US-6.1 #5: mọi thay đổi Xu chỉ đi qua dịch vụ ví", () => {
  it("không nơi nào ngoài wallet.ts (và seed test) ghi trực tiếp vào wallet.coins", () => {
    const dir = join(__dirname, "..", "src");
    const offenders: string[] = [];
    const walk = (d: string) => {
      for (const e of readdirSync(d, { withFileTypes: true })) {
        const p = join(d, e.name);
        if (e.isDirectory()) walk(p);
        else if (/\.(ts|tsx)$/.test(e.name) && e.name !== "wallet.ts" && /["'`]wallet\.coins["'`]/.test(readFileSync(p, "utf8"))) offenders.push(p);
      }
    };
    walk(dir);
    expect(offenders).toEqual([]);
  });
});
