import { NextResponse } from "next/server";
import { logoutAll } from "@/server/auth";
import { clearAuthCookies, route } from "@/server/http";

export const POST = route({}, async ({ db, userId }) => {
  await logoutAll(db, userId);
  return clearAuthCookies(NextResponse.json({ ok: true }));
});
