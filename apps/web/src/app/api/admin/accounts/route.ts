import { z } from "zod";
import { ObjectId } from "mongodb";
import { createAccount, deleteByAdmin, listUsers, resetPasswordByAdmin, setLocked, signOutUser, updateAccount, type UserStatus } from "@/server/accounts";
import { route } from "@/server/http";

export const GET = route({ admin: true, limit: [60, 60_000] }, async ({ db, req }) => {
  const p = req.nextUrl.searchParams;
  return listUsers(db, { q: p.get("q") ?? "", status: (p.get("status") ?? "all") as UserStatus, page: Number(p.get("page")) || 1 });
});

const id = z.string().refine((s) => ObjectId.isValid(s), "user_id không hợp lệ");
const Body = z.discriminatedUnion("do", [
  z.object({ do: z.literal("create"), email: z.string().max(200), display_name: z.string().max(40) }),
  z.object({ do: z.literal("update"), user_id: id, display_name: z.string().max(40), toeic_target: z.number().int().min(10).max(990).nullable() }),
  z.object({ do: z.literal("lock"), user_id: id, reason: z.string().max(300) }),
  z.object({ do: z.literal("unlock"), user_id: id, reason: z.string().max(300) }),
  z.object({ do: z.literal("reset_password"), user_id: id, reason: z.string().max(300) }),
  z.object({ do: z.literal("sign_out"), user_id: id }),
  z.object({ do: z.literal("delete"), user_id: id, confirm_email: z.string().max(200), reason: z.string().max(300) }),
]);
export const POST = route({ admin: true, body: Body, limit: [30, 60_000] }, async ({ db, userId }, b) => {
  if (b.do === "create") return createAccount(db, userId, b);
  const target = new ObjectId(b.user_id);
  if (b.do === "update") await updateAccount(db, userId, target, b);
  else if (b.do === "lock" || b.do === "unlock") await setLocked(db, userId, target, b.do === "lock", b.reason);
  else if (b.do === "reset_password") return resetPasswordByAdmin(db, userId, target, b.reason);
  else if (b.do === "sign_out") await signOutUser(db, userId, target);
  else await deleteByAdmin(db, userId, target, b.confirm_email, b.reason);
  return { ok: true };
});
