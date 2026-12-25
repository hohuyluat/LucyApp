import { z } from "zod";
import { examTasks } from "@/server/exam";
import { route } from "@/server/http";

const Query = z.object({ mode: z.enum(["SPEAKING", "WRITING"]), minutes: z.coerce.number().int().min(1).max(240) });
/** Đề Nói/Viết: chỉ đọc, không lưu lượt làm. */
export const GET = route({ limit: [30, 60_000] }, async ({ db, req }) => { const q = Query.parse(Object.fromEntries(req.nextUrl.searchParams)); return examTasks(db, q.mode, q.minutes); });
