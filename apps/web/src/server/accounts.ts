/** Quản lý tài khoản người dùng (US-8.10). Mọi thao tác ghi nhật ký; không áp dụng lên tài khoản admin (admin chỉ cấp/gỡ qua CLI). */
import { randomBytes } from "node:crypto";
import { ObjectId, type Filter } from "mongodb";
import type { Database, UserDoc } from "./db";
import { AppError } from "./errors";
import { auditLog } from "./audit";
import { hashPassword, logoutAll } from "./auth";
import { anonymizeUser } from "./account";
import { createUser } from "./users";
import { getConfig } from "./config";

export const USERS_PER_PAGE = 20;
export type UserStatus = "all" | "active" | "locked" | "deleted";

export async function listUsers(db: Database, o: { q?: string; status?: UserStatus; page?: number } = {}) {
  const filter: Filter<UserDoc> = {};
  const q = (o.q ?? "").trim().slice(0, 80);
  if (q) {
    const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    filter.$or = [{ email: re }, { display_name: re }];
  }
  if (o.status === "active") Object.assign(filter, { deleted_at: null, locked_at: null });
  if (o.status === "locked") Object.assign(filter, { deleted_at: null, locked_at: { $ne: null } });
  if (o.status === "deleted") filter.deleted_at = { $ne: null };
  const page = Math.max(1, Math.floor(o.page ?? 1));
  const [total, docs] = await Promise.all([
    db.c.users.countDocuments(filter),
    db.c.users.find(filter, { projection: { email: 1, display_name: 1, role: 1, level: 1, wallet: 1, created_at: 1, deleted_at: 1, locked_at: 1 } }).sort({ created_at: -1, _id: -1 }).skip((page - 1) * USERS_PER_PAGE).limit(USERS_PER_PAGE).toArray(),
  ]);
  return {
    total, page, pages: Math.max(1, Math.ceil(total / USERS_PER_PAGE)),
    users: docs.map((u) => ({ id: String(u._id), email: u.email, display_name: u.display_name, role: u.role, level: u.level, coins: u.wallet.coins, created_at: u.created_at, status: u.deleted_at ? "deleted" : u.locked_at ? "locked" : "active" })),
  };
}

/** Mật khẩu tạm: đủ chính sách (≥ 8, không toàn số), chỉ trả về một lần, không lưu ở đâu khác dạng hash. */
const tempPassword = () => `Lc-${randomBytes(9).toString("base64url")}`;

async function target(db: Database, userId: ObjectId): Promise<UserDoc> {
  const u = await db.c.users.findOne({ _id: userId, deleted_at: null });
  if (!u) throw new AppError("NOT_FOUND", "Không tìm thấy người dùng");
  if (u.role === "admin") throw new AppError("FORBIDDEN", "Không thao tác được lên tài khoản quản trị");
  return u;
}

export async function createAccount(db: Database, admin: ObjectId, input: { email: string; display_name: string }) {
  const email = input.email.trim().toLowerCase();
  const name = input.display_name.trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new AppError("VALIDATION", "Email không hợp lệ");
  if (name.length < 2 || name.length > 20) throw new AppError("VALIDATION", "Tên hiển thị dài 2–20 ký tự");
  if (await db.c.users.findOne({ email })) throw new AppError("VALIDATION", "Email đã được đăng ký");
  const password = tempPassword();
  const user = await createUser(db, { email, password_hash: await hashPassword(password), display_name: name });
  await db.c.users.updateOne({ _id: user._id }, { $set: { "consent.terms_version": (await getConfig(db)).access.terms_version } });
  await auditLog(db, { admin_id: admin, action: "account.create", target: String(user._id) });
  return { user_id: String(user._id), password };
}

export async function updateAccount(db: Database, admin: ObjectId, userId: ObjectId, patch: { display_name: string; toeic_target: number | null }) {
  const u = await target(db, userId);
  const name = patch.display_name.trim();
  if (name.length < 2 || name.length > 20) throw new AppError("VALIDATION", "Tên hiển thị dài 2–20 ký tự");
  const set = { display_name: name, toeic_target: patch.toeic_target };
  await db.c.users.updateOne({ _id: userId }, { $set: set });
  await auditLog(db, { admin_id: admin, action: "account.update", target: String(userId), diff: { before: { display_name: u.display_name, toeic_target: u.toeic_target }, after: set } });
}

const reasonOf = (r: string) => {
  if (r.trim().length < 5) throw new AppError("VALIDATION", "Bắt buộc ghi lý do (≥ 5 ký tự)");
  return r.trim();
};

/** Khóa: chặn đăng nhập và thu hồi phiên. Access token đang có còn hiệu lực tối đa 15 phút. */
export async function setLocked(db: Database, admin: ObjectId, userId: ObjectId, locked: boolean, reason: string) {
  const why = reasonOf(reason);
  await target(db, userId);
  await db.c.users.updateOne({ _id: userId }, { $set: { locked_at: locked ? new Date() : null } });
  if (locked) await logoutAll(db, userId);
  await auditLog(db, { admin_id: admin, action: locked ? "account.lock" : "account.unlock", target: String(userId), reason: why });
}

export async function resetPasswordByAdmin(db: Database, admin: ObjectId, userId: ObjectId, reason: string) {
  const why = reasonOf(reason);
  await target(db, userId);
  const password = tempPassword();
  await db.c.users.updateOne({ _id: userId }, { $set: { password_hash: await hashPassword(password) }, $addToSet: { auth_providers: "password" } });
  await logoutAll(db, userId);
  await db.c.email_tokens.deleteMany({ user_id: userId, purpose: "reset" });
  await auditLog(db, { admin_id: admin, action: "account.reset_password", target: String(userId), reason: why });
  return { password };
}

export async function signOutUser(db: Database, admin: ObjectId, userId: ObjectId) {
  await target(db, userId);
  await logoutAll(db, userId);
  await auditLog(db, { admin_id: admin, action: "account.sign_out", target: String(userId) });
}

/** Xóa = ẩn danh hóa (giống người dùng tự xóa), không hoàn tác được → phải gõ lại email. */
export async function deleteByAdmin(db: Database, admin: ObjectId, userId: ObjectId, confirmEmail: string, reason: string) {
  const why = reasonOf(reason);
  const u = await target(db, userId);
  if (confirmEmail.trim().toLowerCase() !== u.email) throw new AppError("VALIDATION", "Email xác nhận không khớp");
  await anonymizeUser(db, userId);
  await auditLog(db, { admin_id: admin, action: "account.delete", target: String(userId), reason: why });
}
