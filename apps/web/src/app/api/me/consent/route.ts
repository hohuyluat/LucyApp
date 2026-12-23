import { ConsentBody } from "@lucy/schemas";
import { route } from "@/server/http";
import { getConfig } from "@/server/config";
import { AppError } from "@/server/errors";

/** US-10.4: ghi nhận đồng ý lại khi `access.terms_version` thay đổi. */
export const POST = route({ body: ConsentBody }, async ({ db, userId }, b) => {
  const cfg = await getConfig(db);
  if (b.terms_version !== cfg.access.terms_version) throw new AppError("VALIDATION", "Phiên bản điều khoản không khớp");
  await db.c.users.updateOne({ _id: userId }, { $set: { "consent.terms_version": b.terms_version, "consent.accepted_at": new Date() } });
  return { ok: true };
});
