import { z } from "zod";
import { listReports, setReportsStatus } from "@/server/reports";
import { route } from "@/server/http";

export const GET = route({ admin: true }, async ({ db, req }) => ({ rows: await listReports(db, (req.nextUrl.searchParams.get("status") as "OPEN") ?? "OPEN") }));
export const POST = route({ admin: true, body: z.object({ word_id: z.string(), status: z.enum(["FIXED", "REJECTED", "OPEN"]) }) }, async ({ db, userId }, b) => ({ changed: await setReportsStatus(db, userId, b.word_id, b.status) }));
