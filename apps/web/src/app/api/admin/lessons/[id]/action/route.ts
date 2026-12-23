import { z } from "zod";
import type { NextRequest } from "next/server";
import { route } from "@/server/http";
import { markReviewed, publishLesson, unpublishLesson } from "@/server/content";

const Body = z.discriminatedUnion("do", [
  z.object({ do: z.literal("review"), checklist: z.record(z.string(), z.boolean()) }),
  z.object({ do: z.literal("publish"), reason: z.string().max(300).optional() }),
  z.object({ do: z.literal("unpublish") }),
]);
export async function POST(req: NextRequest, p: { params: Promise<{ id: string }> }) {
  const { id } = await p.params;
  return route({ admin: true, body: Body, limit: [60, 60_000] }, async ({ db, userId }, b) => {
    if (b.do === "review") await markReviewed(db, userId, id, b.checklist);
    else if (b.do === "publish") return { ok: true, qa: (await publishLesson(db, userId, id, { reason: b.reason })).status };
    else await unpublishLesson(db, userId, id);
    return { ok: true };
  })(req);
}
