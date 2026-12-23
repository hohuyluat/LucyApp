import { listAudit } from "@/server/audit";
import { route } from "@/server/http";

export const GET = route({ admin: true }, async ({ db, req }) => {
  const q = req.nextUrl.searchParams;
  return { rows: await listAudit(db, { admin_id: q.get("admin") ?? undefined, action: q.get("action") ?? undefined, from: q.get("from") ? new Date(q.get("from")!) : undefined, to: q.get("to") ? new Date(q.get("to")!) : undefined, limit: Number(q.get("limit") ?? 100) }) };
});
