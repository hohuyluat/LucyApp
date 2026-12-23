import { createHash, randomBytes } from "node:crypto";
import { hash, verify } from "@node-rs/argon2";
import { SignJWT, jwtVerify } from "jose";
import { ObjectId } from "mongodb";
import type { Database, UserDoc } from "./db";
import { AppError } from "./errors";
import { env } from "./env";
import { getConfig } from "./config";
import { createUser } from "./users";
import { getNotifier } from "./notifier";
import { track } from "./analytics";

export const ACCESS_TTL_S = 15 * 60;
export const REFRESH_TTL_S = 30 * 24 * 3600;
// argon2id (mặc định của @node-rs/argon2)
export const hashPassword = (pw: string) => hash(pw, { memoryCost: 19456, timeCost: 2, parallelism: 1 });
export const verifyPassword = (h: string, pw: string) => (h ? verify(h, pw).catch(() => false) : Promise.resolve(false));

const key = () => new TextEncoder().encode(env().JWT_SECRET);
const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
export const hashToken = sha256;

export async function signAccess(user: Pick<UserDoc, "_id" | "role">): Promise<string> {
  return new SignJWT({ role: user.role }).setProtectedHeader({ alg: "HS256" }).setSubject(String(user._id)).setIssuedAt().setExpirationTime(`${ACCESS_TTL_S}s`).sign(key());
}

export async function verifyAccess(token: string): Promise<{ userId: ObjectId; role: "user" | "admin" } | null> {
  try {
    const { payload } = await jwtVerify(token, key(), { algorithms: ["HS256"] });
    if (!payload.sub || !ObjectId.isValid(payload.sub)) return null;
    return { userId: new ObjectId(payload.sub), role: payload.role === "admin" ? "admin" : "user" };
  } catch {
    return null;
  }
}

export interface Tokens { access: string; refresh: string }

async function issueTokens(database: Database, user: Pick<UserDoc, "_id" | "role">, family?: string, now = new Date()): Promise<Tokens> {
  const refresh = randomBytes(32).toString("base64url");
  await database.c.auth_sessions.insertOne({ user_id: user._id, family: family ?? randomBytes(8).toString("hex"), refresh_hash: sha256(refresh), used: false, created_at: now, expires_at: new Date(now.getTime() + REFRESH_TTL_S * 1000) });
  return { access: await signAccess(user), refresh };
}

/** Chính sách mật khẩu (US-1.5 #3): ≥ 8 ký tự, không toàn số, không chứa phần đầu email. */
export function passwordProblem(pw: string, email?: string): string | null {
  if (pw.length < 8) return "Mật khẩu cần ít nhất 8 ký tự";
  if (/^\d+$/.test(pw)) return "Mật khẩu không được chỉ gồm chữ số";
  const local = email?.split("@")[0]?.toLowerCase();
  if (local && local.length >= 4 && pw.toLowerCase().includes(local)) return "Mật khẩu không được chứa tên email";
  return null;
}

/** Cloudflare Turnstile (US-1.11): chỉ bắt buộc khi cấu hình TURNSTILE_SECRET. */
export async function verifyTurnstile(token: string | undefined, fetchImpl: typeof fetch = fetch): Promise<void> {
  const secret = process.env.TURNSTILE_SECRET;
  if (!secret) return;
  if (!token) throw new AppError("VALIDATION", "Vui lòng xác nhận bạn không phải robot");
  const r = await fetchImpl("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ secret, response: token }) });
  const j = (await r.json().catch(() => ({}))) as { success?: boolean };
  if (!j.success) throw new AppError("VALIDATION", "Xác nhận robot không hợp lệ");
}

export interface RegisterInput { email: string; password: string; display_name: string; toeic_target?: number; invite_code?: string; turnstile_token?: string }

export async function register(database: Database, b: RegisterInput, o: { turnstileFetch?: typeof fetch } = {}) {
  const cfg = await getConfig(database);
  if (!cfg.access.registration_open) throw new AppError("FORBIDDEN", "Đăng ký đang tạm đóng");
  await verifyTurnstile(b.turnstile_token, o.turnstileFetch);
  const email = b.email.trim().toLowerCase();
  const domain = email.split("@")[1] ?? "";
  if (cfg.access.disposable_domains.includes(domain)) throw new AppError("VALIDATION", "Vui lòng dùng email thật (không dùng email dùng một lần)");
  const problem = passwordProblem(b.password, email);
  if (problem) throw new AppError("VALIDATION", problem);
  if (await database.c.users.findOne({ email })) throw new AppError("VALIDATION", "EMAIL_TAKEN: Email đã được đăng ký, hãy đăng nhập");

  let invite: ObjectId | null = null;
  if (cfg.access.invite_required) {
    const inv = await database.c.invites.findOneAndUpdate({ code: b.invite_code ?? "", used_by: null }, { $set: { used_at: new Date(), used_email_hash: sha256(email) } });
    if (!inv) throw new AppError("FORBIDDEN", "Cần mã mời hợp lệ để đăng ký");
    invite = inv._id;
  }
  const user = await createUser(database, { email, password_hash: await hashPassword(b.password), display_name: b.display_name, toeic_target: b.toeic_target ?? null });
  await database.c.users.updateOne({ _id: user._id }, { $set: { "consent.terms_version": cfg.access.terms_version } });
  if (invite) await database.c.invites.updateOne({ _id: invite }, { $set: { used_by: user._id } });
  await track(database, "signup_completed", user, { method: "password" });
  return { user, tokens: await issueTokens(database, user) };
}

const DUMMY: { h?: Promise<string> } = {};
const assertNotLocked = (u: Pick<UserDoc, "locked_at">) => {
  if (u.locked_at) throw new AppError("FORBIDDEN", "Tài khoản đang bị khóa, hãy liên hệ quản trị viên");
};

export async function login(database: Database, b: { email: string; password: string }) {
  const user = await database.c.users.findOne({ email: b.email.trim().toLowerCase(), deleted_at: null });
  DUMMY.h ??= hashPassword("not-a-real-password");
  const ok = await verifyPassword(user?.password_hash || (await DUMMY.h), b.password);
  if (!user || !user.password_hash || !ok) throw new AppError("UNAUTHENTICATED", "Email hoặc mật khẩu không đúng");
  assertNotLocked(user); // sau khi đúng mật khẩu: không lộ trạng thái cho người đoán email
  return { user, tokens: await issueTokens(database, user) };
}

/**
 * Refresh xoay vòng (US-1.3 #2): token đã dùng bị đánh dấu `used`; dùng lại → thu hồi CẢ family và buộc đăng nhập lại.
 */
export async function refresh(database: Database, refreshToken: string) {
  const now = new Date();
  const h = sha256(refreshToken);
  const doc = await database.c.auth_sessions.findOneAndUpdate({ refresh_hash: h, used: false, expires_at: { $gt: now } }, { $set: { used: true } });
  if (!doc) {
    const reused = await database.c.auth_sessions.findOne({ refresh_hash: h });
    if (reused?.used) await database.c.auth_sessions.deleteMany({ family: reused.family });
    throw new AppError("UNAUTHENTICATED", "Phiên đăng nhập đã hết hạn");
  }
  const user = await database.c.users.findOne({ _id: doc.user_id as ObjectId, deleted_at: null });
  if (!user) throw new AppError("UNAUTHENTICATED", "Tài khoản không tồn tại");
  assertNotLocked(user);
  return { user, tokens: await issueTokens(database, user, doc.family as string) };
}

export async function logout(database: Database, refreshToken: string | undefined) {
  if (!refreshToken) return;
  const d = await database.c.auth_sessions.findOne({ refresh_hash: sha256(refreshToken) });
  if (d) await database.c.auth_sessions.deleteMany({ family: d.family });
}
export async function logoutAll(database: Database, userId: ObjectId) {
  await database.c.auth_sessions.deleteMany({ user_id: userId });
}

const RESET_TTL_MS = 30 * 60_000;

/** US-1.5: luôn trả như nhau dù email có tồn tại hay không. */
export async function forgotPassword(database: Database, emailRaw: string, now = new Date()): Promise<void> {
  const email = emailRaw.trim().toLowerCase();
  const user = await database.c.users.findOne({ email, deleted_at: null });
  if (!user) return;
  const token = randomBytes(32).toString("base64url");
  await database.c.email_tokens.insertOne({ user_id: user._id, token_hash: sha256(token), purpose: "reset", created_at: now, expires_at: new Date(now.getTime() + RESET_TTL_MS) });
  const link = `${env().APP_ORIGIN}/reset-password?token=${token}`;
  await getNotifier().send({ to: email, subject: "Đặt lại mật khẩu Lucy", text: `Bạn (hoặc ai đó) đã yêu cầu đặt lại mật khẩu.\nMở liên kết sau trong vòng 30 phút:\n${link}\n\nNếu không phải bạn, hãy bỏ qua email này.` });
}

export async function resetPassword(database: Database, token: string, newPassword: string, now = new Date()): Promise<void> {
  const doc = await database.c.email_tokens.findOneAndDelete({ token_hash: sha256(token), purpose: "reset", expires_at: { $gt: now } });
  if (!doc) throw new AppError("VALIDATION", "Liên kết không hợp lệ hoặc đã hết hạn");
  const user = await database.c.users.findOne({ _id: doc.user_id as ObjectId, deleted_at: null });
  if (!user) throw new AppError("VALIDATION", "Liên kết không hợp lệ hoặc đã hết hạn");
  const problem = passwordProblem(newPassword, user.email);
  if (problem) { // trả token lại để người dùng thử mật khẩu khác
    await database.c.email_tokens.insertOne(doc);
    throw new AppError("VALIDATION", problem);
  }
  await database.c.users.updateOne({ _id: user._id }, { $set: { password_hash: await hashPassword(newPassword) } });
  await database.c.auth_sessions.deleteMany({ user_id: user._id }); // thu hồi mọi phiên cũ
  await database.c.email_tokens.deleteMany({ user_id: user._id, purpose: "reset" });
}

// ---- Google OAuth (US-1.4): chỉ bật khi có GOOGLE_OAUTH_CLIENT_ID/SECRET ----
export const googleEnabled = () => !!(process.env.GOOGLE_OAUTH_CLIENT_ID && process.env.GOOGLE_OAUTH_CLIENT_SECRET);
export const googleRedirect = () => `${env().APP_ORIGIN}/api/auth/google/callback`;

export function googleAuthUrl(state: string): string {
  const p = new URLSearchParams({ client_id: process.env.GOOGLE_OAUTH_CLIENT_ID!, redirect_uri: googleRedirect(), response_type: "code", scope: "openid email profile", state, prompt: "select_account" });
  return `https://accounts.google.com/o/oauth2/v2/auth?${p}`;
}

export interface GoogleProfile { email: string; email_verified: boolean; name?: string }

export async function exchangeGoogleCode(code: string, fetchImpl: typeof fetch = fetch): Promise<GoogleProfile> {
  const t = await fetchImpl("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code, client_id: process.env.GOOGLE_OAUTH_CLIENT_ID!, client_secret: process.env.GOOGLE_OAUTH_CLIENT_SECRET!, redirect_uri: googleRedirect(), grant_type: "authorization_code" }),
  });
  const tj = (await t.json().catch(() => ({}))) as { access_token?: string };
  if (!t.ok || !tj.access_token) throw new AppError("UNAUTHENTICATED", "Đăng nhập Google không thành công");
  const u = await fetchImpl("https://openidconnect.googleapis.com/v1/userinfo", { headers: { authorization: `Bearer ${tj.access_token}` } });
  const uj = (await u.json().catch(() => ({}))) as Partial<GoogleProfile>;
  if (!uj.email) throw new AppError("UNAUTHENTICATED", "Không lấy được email từ Google");
  return { email: uj.email, email_verified: !!uj.email_verified, name: uj.name };
}

/** Đăng nhập bằng hồ sơ Google đã xác minh: tạo user mới hoặc liên kết provider vào tài khoản cùng email. */
export async function loginWithGoogle(database: Database, p: GoogleProfile) {
  if (!p.email_verified) throw new AppError("UNAUTHENTICATED", "Email Google chưa được xác minh");
  const email = p.email.toLowerCase();
  let user = await database.c.users.findOne({ email, deleted_at: null });
  if (user) {
    assertNotLocked(user);
    await database.c.users.updateOne({ _id: user._id }, { $addToSet: { auth_providers: "google" }, $set: { email_verified_at: user.email_verified_at ?? new Date() } });
  } else {
    const cfg = await getConfig(database);
    if (!cfg.access.registration_open || cfg.access.invite_required) throw new AppError("FORBIDDEN", "Đăng ký đang tạm đóng hoặc cần mã mời");
    user = await createUser(database, { email, password_hash: "", display_name: (p.name ?? email.split("@")[0]!).slice(0, 20).padEnd(2, "_") });
    await database.c.users.updateOne({ _id: user._id }, { $set: { auth_providers: ["google"], email_verified_at: new Date(), "consent.terms_version": cfg.access.terms_version } });
    await track(database, "signup_completed", user, { method: "google" });
  }
  const fresh = (await database.c.users.findOne({ _id: user._id }))!;
  return { user: fresh, tokens: await issueTokens(database, fresh) };
}
