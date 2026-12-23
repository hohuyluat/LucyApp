import { PurchaseBody } from "@lucy/schemas";
import { purchase } from "@/server/shop";
import { route } from "@/server/http";

export const POST = route({ body: PurchaseBody, limit: [20, 60_000] }, async ({ db, userId }, b) => purchase(db, userId, b));
