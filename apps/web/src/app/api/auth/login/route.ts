import { NextResponse } from "next/server";
import { LoginBody } from "@lucy/schemas";
import { login } from "@/server/auth";
import { ip, route, setAuthCookies } from "@/server/http";
import { rateLimit } from "@/server/ratelimit";
import { AppError } from "@/server/errors";

export const POST = route({ auth: false, body: LoginBody }, async ({ db, req }, body) => {
  // IP + email (US-0.6)
  if (!rateLimit(`login:${ip(req)}:${body.email.toLowerCase()}`, 8, 15 * 60_000)) throw new AppError("RATE_LIMITED", "Quá nhiều lần đăng nhập sai, thử lại sau");
  const { user, tokens } = await login(db, body);
  return setAuthCookies(NextResponse.json({ id: String(user._id), display_name: user.display_name }), tokens);
});
