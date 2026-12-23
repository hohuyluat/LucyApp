import { NextResponse } from "next/server";
import { RegisterBody } from "@lucy/schemas";
import { register } from "@/server/auth";
import { ip, route, setAuthCookies } from "@/server/http";
import { rateLimit } from "@/server/ratelimit";
import { AppError } from "@/server/errors";

export const POST = route({ auth: false, body: RegisterBody }, async ({ db, req }, body) => {
  if (!rateLimit(`register:${ip(req)}`, 10, 3600_000)) throw new AppError("RATE_LIMITED", "Quá nhiều lần đăng ký, thử lại sau");
  const { user, tokens } = await register(db, body);
  return setAuthCookies(NextResponse.json({ id: String(user._id), display_name: user.display_name }), tokens);
});
