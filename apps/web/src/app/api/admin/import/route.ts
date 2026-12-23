import { z } from "zod";
import { importWords, IMPORT_MAX_ROWS } from "@/server/import";
import { route } from "@/server/http";

const Body = z.object({
  rows: z.array(z.record(z.string(), z.string().max(500))).max(IMPORT_MAX_ROWS),
  license: z.string().max(100),
  attribution: z.string().max(200),
  dry_run: z.boolean(),
});
export const POST = route({ admin: true, body: Body, limit: [20, 60_000] }, async ({ db, userId }, b) => importWords(db, userId, b));
