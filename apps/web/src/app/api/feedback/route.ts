import { z } from "zod";
import { FeedbackBody } from "@lucy/schemas";
import { dismissFeedback, feedbackDue, submitFeedback } from "@/server/reports";
import { route } from "@/server/http";
import { getUser } from "@/server/users";

export const GET = route({}, async ({ db, userId }) => {
  const u = await getUser(db, userId);
  return { due: await feedbackDue(db, userId, u.stats?.lessons_completed ?? 0) };
});
export const POST = route({ body: FeedbackBody.or(z.object({ dismiss: z.literal(true), milestone: z.union([z.literal(3), z.literal(10)]) })), limit: [10, 3600_000] }, async ({ db, userId }, b) => {
  if ("dismiss" in b) await dismissFeedback(db, userId, b.milestone);
  else await submitFeedback(db, userId, b);
  return { ok: true };
});
