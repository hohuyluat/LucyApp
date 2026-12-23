import { NextResponse } from "next/server";
import { logout } from "@/server/auth";
import { REFRESH_COOKIE, clearAuthCookies, route } from "@/server/http";

export const POST = route({ auth: false }, async ({ db, req }) => {
  await logout(db, req.cookies.get(REFRESH_COOKIE)?.value);
  return clearAuthCookies(NextResponse.json({ ok: true }));
});
