import { ResetBody } from "@lucy/schemas";
import { resetPassword } from "@/server/auth";
import { ip, route } from "@/server/http";
import { rateLimit } from "@/server/ratelimit";
import { AppError } from "@/server/errors";

export const POST = route({ auth: false, body: ResetBody }, async ({ db, req }, b) => {
  if (!rateLimit(`reset:${ip(req)}`, 10, 3600_000)) throw new AppError("RATE_LIMITED", "Thử lại sau");
  await resetPassword(db, b.token, b.password);
  return { ok: true };
});
