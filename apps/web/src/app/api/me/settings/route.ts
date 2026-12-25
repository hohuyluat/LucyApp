import { z } from "zod";
import { AVATARS, THEMES } from "@lucy/schemas";
import { route } from "@/server/http";
import { AppError } from "@/server/errors";

const Body = z.object({
  music: z.boolean().optional(),
  sfx: z.boolean().optional(),
  analytics_opt_out: z.boolean().optional(),
  reduced_effects: z.boolean().optional(),
  unlimited_time: z.boolean().optional(),
  avatar: z.enum(AVATARS).optional(),
  theme: z.enum(THEMES).optional(),
  display_name: z.string().trim().min(2).max(20).optional(),
  timezone: z.string().refine((tz) => { try { new Intl.DateTimeFormat("en", { timeZone: tz }); return true; } catch { return false; } }, "Múi giờ không hợp lệ").optional(),
  toeic_target: z.union([z.literal(500), z.literal(750), z.literal(850)]).optional(),
});
export const PATCH = route({ body: Body, limit: [30, 60_000] }, async ({ db, userId }, b) => {
  const set: Record<string, unknown> = {};
  for (const k of ["music", "sfx", "analytics_opt_out", "reduced_effects", "unlimited_time", "timezone", "avatar", "theme"] as const) if (b[k] !== undefined) set[`settings.${k}`] = b[k];
  if (b.toeic_target !== undefined) set.toeic_target = b.toeic_target;
  if (b.display_name !== undefined) set.display_name = b.display_name;
  if (!Object.keys(set).length) throw new AppError("VALIDATION", "Không có thay đổi");
  await db.c.users.updateOne({ _id: userId }, { $set: set });
  return { ok: true };
});
