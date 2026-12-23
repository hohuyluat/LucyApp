import { z } from "zod";
import { ObjectId } from "mongodb";
import { adjustCoins, adminGrantItem, adminRevokeItem, lookupUser } from "@/server/admin";
import { route } from "@/server/http";
import { AppError } from "@/server/errors";

export const GET = route({ admin: true, limit: [60, 60_000] }, async ({ db, req }) => {
  const email = req.nextUrl.searchParams.get("email");
  if (!email) throw new AppError("VALIDATION", "Thiếu email");
  return lookupUser(db, email);
});
const Body = z.discriminatedUnion("do", [
  z.object({ do: z.literal("adjust"), user_id: z.string(), delta: z.number().int(), reason: z.string() }),
  z.object({ do: z.literal("grant"), user_id: z.string(), sku: z.string(), reason: z.string() }),
  z.object({ do: z.literal("revoke"), user_id: z.string(), sku: z.string(), reason: z.string() }),
]);
export const POST = route({ admin: true, body: Body, limit: [30, 60_000] }, async ({ db, userId }, b) => {
  if (!ObjectId.isValid(b.user_id)) throw new AppError("VALIDATION", "user_id không hợp lệ");
  const target = new ObjectId(b.user_id);
  if (b.do === "adjust") return adjustCoins(db, userId, target, b.delta, b.reason);
  if (b.do === "grant") return adminGrantItem(db, userId, target, b.sku, b.reason);
  await adminRevokeItem(db, userId, target, b.sku, b.reason);
  return { ok: true };
});
