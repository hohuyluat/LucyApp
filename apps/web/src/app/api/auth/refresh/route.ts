import { NextResponse } from "next/server";
import { refresh } from "@/server/auth";
import { REFRESH_COOKIE, clearAuthCookies, route, setAuthCookies } from "@/server/http";
import { AppError } from "@/server/errors";

export const POST = route({ auth: false }, async ({ db, req }) => {
  const rt = req.cookies.get(REFRESH_COOKIE)?.value;
  if (!rt) throw new AppError("UNAUTHENTICATED", "Chưa đăng nhập");
  try {
    const { user, tokens } = await refresh(db, rt);
    return setAuthCookies(NextResponse.json({ id: String(user._id) }), tokens);
  } catch (e) {
    const res = NextResponse.json({ error: { code: "UNAUTHENTICATED", message: "Phiên đăng nhập đã hết hạn" } }, { status: 401 });
    clearAuthCookies(res);
    if (e instanceof AppError) return res;
    throw e;
  }
});
