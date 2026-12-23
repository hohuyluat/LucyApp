import type { ObjectId } from "mongodb";
import type { Database } from "./db";

/** US-8.1: mọi thao tác ghi của admin/CLI đều có nhật ký (admin_id, action, target, diff, ts). */
export async function auditLog(db: Database, e: { admin_id: ObjectId | "cli"; action: string; target: string; diff?: unknown; reason?: string }): Promise<void> {
  await db.c.admin_audit_logs.insertOne({ admin_id: e.admin_id, action: e.action, target: e.target, diff: e.diff ?? null, reason: e.reason ?? null, ts: new Date() });
}

export async function listAudit(db: Database, f: { admin_id?: string; action?: string; from?: Date; to?: Date; limit?: number }) {
  const q: Record<string, unknown> = {};
  if (f.admin_id) q.admin_id = f.admin_id === "cli" ? "cli" : (await import("mongodb")).ObjectId.isValid(f.admin_id) ? new (await import("mongodb")).ObjectId(f.admin_id) : f.admin_id;
  if (f.action) q.action = f.action;
  if (f.from || f.to) q.ts = { ...(f.from ? { $gte: f.from } : {}), ...(f.to ? { $lte: f.to } : {}) };
  const rows = await db.c.admin_audit_logs.find(q).sort({ ts: -1 }).limit(Math.min(f.limit ?? 100, 500)).toArray();
  return rows.map((r) => ({ id: String(r._id), admin_id: String(r.admin_id), action: r.action, target: r.target, diff: r.diff, reason: r.reason, ts: r.ts }));
}
