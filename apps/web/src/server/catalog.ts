import type { ShopItemDoc } from "./db";

type Row = [sku: string, slot: ShopItemDoc["slot"], name: string, emoji: string, price: number, minLevel: number, rarity: ShopItemDoc["rarity"]];

/**
 * US-6.14 — danh mục khởi điểm (PRD §6.3 + bổ sung để đủ ≥ 20 món). Giá/level là ĐỀ XUẤT, chỉnh theo beta.
 * Định giá: món thường ≈ 1–2 ngày chơi đều (cap 200 Xu/ngày), món hiếm ≈ 1–2 tuần (≈ 1.400–2.800 Xu).
 * Có ≥ 3 món ≤ 150 Xu mua được ngay trong ngày đầu.
 */
const ROWS: Row[] = [
  ["HAT_WOOL", "OUTFIT", "Mũ len", "🧢", 100, 1, "COMMON"],
  ["HAT_BOW", "OUTFIT", "Nơ bướm", "🎀", 60, 1, "COMMON"],
  ["HAT_PARTY", "OUTFIT", "Mũ tiệc", "🥳", 120, 1, "COMMON"],
  ["SCARF_RED", "OUTFIT", "Khăn đỏ", "🧣", 180, 2, "COMMON"],
  ["GLASSES_SUN", "OUTFIT", "Kính râm", "🕶️", 250, 3, "COMMON"],
  ["SUIT_OFFICE", "OUTFIT", "Áo vest công sở", "👔", 400, 5, "RARE"],
  ["HAT_PILOT", "OUTFIT", "Mũ phi công", "🧑‍✈️", 450, 8, "RARE"],
  ["CAPE_WIZARD", "OUTFIT", "Áo choàng pháp sư", "🧙", 600, 12, "EPIC"],
  ["CROWN_GOLD", "OUTFIT", "Vương miện vàng", "👑", 1400, 20, "LEGENDARY"],
  ["FRAME_LEAF", "FRAME", "Khung lá xanh", "🍃", 100, 1, "COMMON"],
  ["FRAME_BRONZE", "FRAME", "Khung đồng", "🥉", 150, 2, "COMMON"],
  ["FRAME_SILVER", "FRAME", "Khung bạc", "🥈", 500, 6, "RARE"],
  ["FRAME_GOLD", "FRAME", "Khung vàng", "🥇", 800, 10, "EPIC"],
  ["FRAME_GLOW", "FRAME", "Khung phát sáng", "✨", 1200, 15, "EPIC"],
  ["PET_FISH", "PET", "Cá vàng", "🐟", 300, 2, "COMMON"],
  ["PET_CAT", "PET", "Mèo con", "🐱", 500, 4, "RARE"],
  ["PET_BIRD", "PET", "Chim sẻ", "🐦", 700, 6, "RARE"],
  ["PET_TURTLE", "PET", "Rùa vàng", "🐢", 900, 9, "EPIC"],
  ["PET_DRAGON", "PET", "Rồng nhỏ", "🐲", 1500, 16, "LEGENDARY"],
];

export function buildCatalog(shield: { price: number; max: number } = { price: 80, max: 5 }): ShopItemDoc[] {
  const items: ShopItemDoc[] = ROWS.map(([sku, slot, name, emoji, price, minLevel, rarity], i) => ({
    sku, type: slot as ShopItemDoc["type"], slot, name_vi: name, price_coins: price, min_level: minLevel, rarity,
    stackable: false, max_stack: 1, asset_url: null, emoji, is_active: true, sort: (i + 1) * 10,
  }));
  items.push({
    sku: "SHIELD_STREAK", type: "CONSUMABLE", slot: "NONE", name_vi: "Khiên Streak", price_coins: shield.price, min_level: 1, rarity: "COMMON",
    stackable: true, max_stack: shield.max, asset_url: null, emoji: "🛡️", is_active: true, sort: 5,
  });
  return items;
}

export interface CatalogProblem { sku: string; problem: string }

/** Validator US-6.14 #3. */
export function validateCatalog(items: readonly ShopItemDoc[], maxLevel: number): CatalogProblem[] {
  const out: CatalogProblem[] = [];
  const seen = new Set<string>();
  for (const it of items) {
    if (seen.has(it.sku)) out.push({ sku: it.sku, problem: "sku trùng" });
    seen.add(it.sku);
    if (!(it.price_coins > 0)) out.push({ sku: it.sku, problem: "giá phải > 0" });
    if (it.min_level > maxLevel) out.push({ sku: it.sku, problem: "min_level vượt max_level" });
  }
  return out;
}

/** Bảng mô phỏng: số ngày chơi đều (đạt cap Xu/ngày) để mua từng món (US-6.14 #4). */
export function daysToAfford(items: readonly ShopItemDoc[], dailyCoinCap: number): { sku: string; price: number; min_level: number; days: number }[] {
  return items.map((i) => ({ sku: i.sku, price: i.price_coins, min_level: i.min_level, days: Math.ceil(i.price_coins / dailyCoinCap) }));
}
