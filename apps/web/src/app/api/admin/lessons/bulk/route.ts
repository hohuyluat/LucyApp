import { z } from "zod";
import { bulkPublish } from "@/server/content";
import { route } from "@/server/http";

const Body = z.object({ ids: z.array(z.string().max(20)).min(1).max(300), publish: z.boolean() });
export const POST = route({ admin: true, body: Body, limit: [20, 60_000] }, async ({ db, userId }, b) => bulkPublish(db, userId, b.ids, b.publish));
