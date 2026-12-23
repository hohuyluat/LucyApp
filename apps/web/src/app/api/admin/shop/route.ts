import { createShopItem, listShopItemsAdmin, updateShopItem } from "@/server/admin";
import { route } from "@/server/http";
import { z } from "zod";

export const GET = route({ admin: true }, async ({ db }) => ({ items: await listShopItemsAdmin(db) }));
export const POST = route({ admin: true, body: z.record(z.string(), z.unknown()) }, async ({ db, userId }, b) => { await createShopItem(db, userId, b); return { ok: true }; });
export const PATCH = route({ admin: true, body: z.object({ sku: z.string(), patch: z.record(z.string(), z.unknown()) }) }, async ({ db, userId }, b) => { await updateShopItem(db, userId, b.sku, b.patch); return { ok: true }; });
