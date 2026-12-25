import type { Database } from "./db";
import { COLLECTION_NAMES } from "./db";

/** US-0.2: tạo toàn bộ collection + index (TS §2). Chạy lại không lỗi. */
export async function initDatabase({ db, c }: Database): Promise<void> {
  const existing = new Set((await db.listCollections({}, { nameOnly: true }).toArray()).map((x) => x.name));
  for (const name of COLLECTION_NAMES) if (!existing.has(name)) await db.createCollection(name);

  await c.users.createIndex({ email: 1 }, { unique: true });
  await c.users.createIndex({ total_xp: -1 });
  await c.lessons.createIndex({ lesson_id: 1 }, { unique: true });
  await c.lessons.createIndex({ is_published: 1, zone: 1, difficulty: 1 });
  await c.word_bank.createIndex({ word_id: 1 }, { unique: true });
  await c.word_bank.createIndex({ pos: 1, zone: 1 });
  await c.user_word_progress.createIndex({ user_id: 1, word_id: 1 }, { unique: true });
  await c.user_word_progress.createIndex({ user_id: 1, next_review_at: 1 });
  await c.lesson_sessions.createIndex({ user_id: 1, status: 1 });
  await c.lesson_sessions.createIndex({ user_id: 1, completed_at: -1 });
  await c.lesson_sessions.createIndex({ user_id: 1, lesson_id: 1 });
  // tối đa một phiên IN_PROGRESS mỗi user
  await c.lesson_sessions.createIndex({ user_id: 1 }, { unique: true, partialFilterExpression: { status: "IN_PROGRESS" }, name: "one_in_progress_per_user" });
  await c.arcade_runs.createIndex({ user_id: 1, local_date: 1, rewarded: 1 });
  await c.arcade_runs.createIndex({ started_at: 1 }, { expireAfterSeconds: 90 * 86400 });
  await c.life_states.createIndex({ user_id: 1 }, { unique: true });
  await c.life_runs.createIndex({ user_id: 1, local_date: 1, rewarded: 1 });
  await c.life_runs.createIndex({ user_id: 1, started_at: -1 });
  await c.life_runs.createIndex({ user_id: 1, act_key: 1 }, { unique: true, partialFilterExpression: { act_key: { $type: "string" } }, name: "one_act_per_key" });
  await c.life_runs.createIndex({ started_at: 1 }, { expireAfterSeconds: 90 * 86400 });
  await c.review_runs.createIndex({ user_id: 1, started_at: -1 });
  await c.review_runs.createIndex({ started_at: 1 }, { expireAfterSeconds: 90 * 86400 });
  await c.exam_runs.createIndex({ user_id: 1, started_at: -1 });
  await c.exam_runs.createIndex({ started_at: 1 }, { expireAfterSeconds: 180 * 86400 });
  await c.wallet_transactions.createIndex({ idempotency_key: 1 }, { unique: true });
  await c.wallet_transactions.createIndex({ user_id: 1, created_at: -1 });
  await c.shop_items.createIndex({ sku: 1 }, { unique: true });
  await c.shop_items.createIndex({ is_active: 1, slot: 1 });
  await c.user_inventory.createIndex({ user_id: 1, sku: 1 }, { unique: true });
  // mỗi slot tối đa 1 món đang trang bị
  await c.user_inventory.createIndex({ user_id: 1, slot: 1 }, { unique: true, partialFilterExpression: { is_equipped: true }, name: "one_equipped_per_slot" });
  await c.inventory_transactions.createIndex({ idempotency_key: 1 }, { unique: true });
  await c.inventory_transactions.createIndex({ user_id: 1, created_at: -1 });
  await c.analytics_events.createIndex({ name: 1, ts: 1 });
  await c.analytics_events.createIndex({ user_id: 1, ts: 1 });
  await c.analytics_events.createIndex({ ts: 1 }, { expireAfterSeconds: 180 * 86400 });
  await c.content_reports.createIndex({ status: 1, created_at: 1 });
  await c.auth_sessions.createIndex({ refresh_hash: 1 }, { unique: true });
  await c.auth_sessions.createIndex({ expires_at: 1 }, { expireAfterSeconds: 0 });
  await c.email_tokens.createIndex({ token_hash: 1 }, { unique: true });
  await c.email_tokens.createIndex({ expires_at: 1 }, { expireAfterSeconds: 0 });
  await c.admin_audit_logs.createIndex({ admin_id: 1, ts: -1 });
  await c.feedback.createIndex({ user_id: 1, milestone: 1 }, { unique: true });
  await c.invites.createIndex({ code: 1 }, { unique: true });
  await c.kpi_daily.createIndex({ date: 1 }, { unique: true });
  await c.content_reports.createIndex({ word_id: 1, status: 1 });
  await c.content_reports.createIndex({ user_id: 1, created_at: -1 });
  await c.auth_sessions.createIndex({ user_id: 1 });
  await c.auth_sessions.createIndex({ family: 1 });
}
