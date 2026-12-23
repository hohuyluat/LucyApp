import { ContentReportBody } from "@lucy/schemas";
import { createReport } from "@/server/reports";
import { route } from "@/server/http";
import { getUser } from "@/server/users";

export const POST = route({ body: ContentReportBody, limit: [20, 3600_000] }, async ({ db, userId }, b) => {
  await createReport(db, await getUser(db, userId), b);
  return { ok: true };
});
