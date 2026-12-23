import { ForgotBody } from "@lucy/schemas";
import { forgotPassword, verifyTurnstile } from "@/server/auth";
import { ip, route } from "@/server/http";
import { rateLimit } from "@/server/ratelimit";
import { AppError } from "@/server/errors";

/** Luôn trả cùng một phản hồi dù email có tồn tại hay không (US-1.5). */
export const POST = route({ auth: false, body: ForgotBody }, async ({ db, req }, b) => {
  if (!rateLimit(`forgot:${ip(req)}`, 5, 3600_000) || !rateLimit(`forgot-e:${b.email.toLowerCase()}`, 3, 3600_000)) throw new AppError("RATE_LIMITED", "Bạn yêu cầu quá nhiều lần, thử lại sau");
  await verifyTurnstile(b.turnstile_token);
  await forgotPassword(db, b.email);
  return { ok: true, message: "Nếu email tồn tại, chúng tôi đã gửi hướng dẫn đặt lại mật khẩu." };
});
