import { NextResponse } from "next/server";
import { DeleteAccountBody } from "@lucy/schemas";
import { deleteAccount } from "@/server/account";
import { buildMe } from "@/server/profile";
import { clearAuthCookies, route } from "@/server/http";

export const GET = route({}, async ({ db, userId }) => buildMe(db, userId));

export const DELETE = route({ body: DeleteAccountBody.extend({ confirm_email: DeleteAccountBody.shape.password.optional() }).partial({ password: true }), limit: [5, 3600_000] }, async ({ db, userId }, b) => {
  await deleteAccount(db, userId, { password: b.password, confirm_email: b.confirm_email });
  return clearAuthCookies(NextResponse.json({ ok: true }));
});
