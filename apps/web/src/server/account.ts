import { randomBytes } from "node:crypto";
import type { ObjectId } from "mongodb";
import type { Database } from "./db";
import { AppError } from "./errors";
import { verifyPassword } from "./auth";
import { getUser } from "./users";

/** US-1.10 #1: dữ liệu của CHÍNH user (không gồm password_hash). */
export async function exportData(db: Database, userId: ObjectId) {
  const u = await getUser(db, userId);
  const { password_hash: _p, ...profile } = u;
  const [progress, sessions, wallet, inventory, invTx, feedback, reports, arcade, life, lifeRuns, reviewRuns, examRuns] = await Promise.all([
    db.c.user_word_progress.find({ user_id: userId }).toArray(),
    db.c.lesson_sessions.find({ user_id: userId }).sort({ started_at: -1 }).limit(500).toArray(),
    db.c.wallet_transactions.find({ user_id: userId }).sort({ created_at: -1 }).toArray(),
    db.c.user_inventory.find({ user_id: userId }).toArray(),
    db.c.inventory_transactions.find({ user_id: userId }).sort({ created_at: -1 }).toArray(),
    db.c.feedback.find({ user_id: userId }).toArray(),
    db.c.content_reports.find({ user_id: userId }).toArray(),
    db.c.arcade_runs.find({ user_id: userId }).sort({ started_at: -1 }).limit(500).toArray(),
    db.c.life_states.findOne({ user_id: userId }),
    db.c.life_runs.find({ user_id: userId }).sort({ started_at: -1 }).limit(500).toArray(),
    db.c.review_runs.find({ user_id: userId }).sort({ started_at: -1 }).limit(500).toArray(),
    db.c.exam_runs.find({ user_id: userId }).sort({ started_at: -1 }).limit(500).toArray(),
  ]);
  return { exported_at: new Date().toISOString(), profile, word_progress: progress, lesson_sessions: sessions, wallet_transactions: wallet, inventory, inventory_transactions: invTx, feedback, content_reports: reports, arcade_runs: arcade, life_state: life, life_runs: lifeRuns, review_runs: reviewRuns, exam_runs: examRuns };
}

/**
 * US-1.10 #2: xóa = ẩn danh hóa. Cần mật khẩu (tài khoản mật khẩu) hoặc nhập lại email (tài khoản Google).
 * Sổ cái giữ nguyên với user_id đã ẩn danh; thu hồi mọi session.
 */
export async function deleteAccount(db: Database, userId: ObjectId, proof: { password?: string; confirm_email?: string }) {
  const u = await getUser(db, userId);
  if (u.password_hash) {
    if (!proof.password || !(await verifyPassword(u.password_hash, proof.password))) throw new AppError("FORBIDDEN", "Mật khẩu không đúng");
  } else if ((proof.confirm_email ?? "").toLowerCase() !== u.email) {
    throw new AppError("FORBIDDEN", "Nhập lại email của bạn để xác nhận");
  }
  await anonymizeUser(db, userId);
}

export async function anonymizeUser(db: Database, userId: ObjectId): Promise<void> {
  const anon = `deleted_${String(userId)}_${randomBytes(3).toString("hex")}@deleted.invalid`;
  await db.c.users.updateOne({ _id: userId }, { $set: { email: anon, display_name: "Người dùng đã xóa", password_hash: "", auth_providers: [], deleted_at: new Date(), toeic_target: null } });
  await Promise.all([db.c.auth_sessions.deleteMany({ user_id: userId }), db.c.email_tokens.deleteMany({ user_id: userId })]);
}
