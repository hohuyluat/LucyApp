import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { googleAuthUrl, googleEnabled } from "@/server/auth";

/** US-1.4: chỉ hoạt động khi có GOOGLE_OAUTH_CLIENT_ID/SECRET; nếu không → 404 (nút ẩn ở UI). */
export async function GET(req: NextRequest) {
  if (!googleEnabled()) return NextResponse.json({ error: { code: "FEATURE_DISABLED", message: "Đăng nhập Google chưa bật" } }, { status: 404 });
  const state = randomBytes(16).toString("base64url");
  const res = NextResponse.redirect(googleAuthUrl(state));
  res.cookies.set("lucy_oauth_state", state, { httpOnly: true, sameSite: "lax", path: "/api/auth/google", maxAge: 600, secure: req.nextUrl.protocol === "https:" });
  return res;
}
