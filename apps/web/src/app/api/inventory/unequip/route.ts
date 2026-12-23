import { EquipBody } from "@lucy/schemas";
import { unequipItem } from "@/server/inventory";
import { withTransaction } from "@/server/db";
import { route } from "@/server/http";

export const POST = route({ body: EquipBody, limit: [60, 60_000] }, async ({ db, userId }, b) => {
  await withTransaction(db, (s) => unequipItem(db, s, userId, b.sku));
  return { ok: true };
});
