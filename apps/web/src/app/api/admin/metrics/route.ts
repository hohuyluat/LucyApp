import { NextResponse } from "next/server";
import { computeKpis, kpiToCsv } from "@/server/kpi";
import { getConfig } from "@/server/config";
import { localDate, addDays } from "@lucy/game-engine";
import { route } from "@/server/http";

export const GET = route({ admin: true, limit: [30, 60_000] }, async ({ db, req }) => {
  const q = req.nextUrl.searchParams;
  const today = localDate(new Date(), "Asia/Ho_Chi_Minh");
  const range = { from: q.get("from") ?? addDays(today, -13), to: q.get("to") ?? today };
  const cfg = await getConfig(db);
  const k = await computeKpis(db, range, { maxLevel: cfg.levels.max_level });
  if (q.get("format") === "csv") return new NextResponse(kpiToCsv(k), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="kpi.csv"' } });
  return k;
});
