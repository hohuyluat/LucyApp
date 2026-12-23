import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/server/db";
import { dropTestDb, makeTestDb, makeUser } from "./helpers";
import { forgotPassword, login, logout, logoutAll, passwordProblem, refresh, register, resetPassword, loginWithGoogle } from "@/server/auth";
import { MemoryNotifier, setNotifier } from "@/server/notifier";
import { deleteAccount, exportData } from "@/server/account";
import { createInvites } from "@/server/admin";
import { AppError } from "@/server/errors";
import { invalidateConfig } from "@/server/config";

let db: Database;
const mail = new MemoryNotifier();
beforeAll(async () => { db = await makeTestDb(); setNotifier(mail); });
afterAll(async () => { setNotifier(null); await dropTestDb(db); });

const reg = (email: string, extra: object = {}) => register(db, { email, password: "Sup3r-secret", display_name: "Lan Anh", ...extra });
const fails = async (p: Promise<unknown>, code?: string) => { const e = await p.then(() => null, (x) => x); expect(e).toBeInstanceOf(AppError); if (code) expect((e as AppError).code).toBe(code); return e as AppError; };

describe("đăng ký / đăng nhập (US-1.2, 1.11)", () => {
  it("đăng ký → đăng nhập; email trùng bị từ chối; không phân biệt hoa thường", async () => {
    await reg("A@Test.dev");
    await fails(reg("a@test.dev"));
    const r = await login(db, { email: "a@test.dev", password: "Sup3r-secret" });
    expect(r.tokens.access).toBeTruthy();
    await fails(login(db, { email: "a@test.dev", password: "sai-mat-khau" }), "UNAUTHENTICATED");
    await fails(login(db, { email: "khong-co@test.dev", password: "x12345678" }), "UNAUTHENTICATED");
  });
  it("chính sách mật khẩu + email dùng một lần", async () => {
    expect(passwordProblem("12345678")).toMatch(/chữ số/);
    expect(passwordProblem("short")).toMatch(/8 ký tự/);
    expect(passwordProblem("xyz-nguyenvanan-1", "nguyenvanan@x.com")).toMatch(/tên email/);
    expect(passwordProblem("Sup3r-secret", "a@b.c")).toBeNull();
    await fails(reg("x@mailinator.com"), "VALIDATION");
  });
  it("bật invite_required: cần mã, mã chỉ dùng một lần; đóng đăng ký → FORBIDDEN", async () => {
    const setAccess = async (values: object) => { await db.c.app_config.updateOne({ _id: "access" as never }, { $set: { values } }, { upsert: true }); invalidateConfig(db); };
    await setAccess({ registration_open: true, invite_required: true, register_per_ip_per_hour: 5, disposable_domains: [], terms_version: "1" });
    await fails(reg("inv0@test.dev"), "FORBIDDEN");
    const [code] = await createInvites(db, 1);
    await reg("inv1@test.dev", { invite_code: code });
    await fails(reg("inv2@test.dev", { invite_code: code }), "FORBIDDEN");
    await setAccess({ registration_open: false, invite_required: false, register_per_ip_per_hour: 5, disposable_domains: [], terms_version: "1" });
    await fails(reg("closed@test.dev"), "FORBIDDEN");
    await setAccess({ registration_open: true, invite_required: false, register_per_ip_per_hour: 5, disposable_domains: ["mailinator.com"], terms_version: "1" });
  });
});

describe("refresh xoay vòng (US-1.3)", () => {
  it("refresh cấp token mới; dùng lại token cũ thu hồi cả family", async () => {
    const r0 = await reg("rt@test.dev");
    const r1 = await refresh(db, r0.tokens.refresh);
    await fails(refresh(db, r0.tokens.refresh), "UNAUTHENTICATED"); // tái sử dụng
    await fails(refresh(db, r1.tokens.refresh), "UNAUTHENTICATED"); // family đã bị thu hồi
  });
  it("logout xóa phiên; logoutAll xóa mọi thiết bị", async () => {
    const a = await reg("lo@test.dev");
    const b = await login(db, { email: "lo@test.dev", password: "Sup3r-secret" });
    await logout(db, a.tokens.refresh);
    await fails(refresh(db, a.tokens.refresh));
    await logoutAll(db, b.user._id);
    await fails(refresh(db, b.tokens.refresh));
  });
  it("20 refresh song song cùng một token → đúng 1 thành công", async () => {
    const r = await reg("par@test.dev");
    const res = await Promise.allSettled(Array.from({ length: 20 }, () => refresh(db, r.tokens.refresh)));
    expect(res.filter((x) => x.status === "fulfilled")).toHaveLength(1);
  });
});

describe("quên / đặt lại mật khẩu (US-1.5)", () => {
  it("email lạ: không lỗi và không gửi thư; email thật: gửi thư, token dùng một lần, thu hồi phiên cũ", async () => {
    mail.sent.length = 0;
    await forgotPassword(db, "ghost@test.dev");
    expect(mail.sent).toHaveLength(0);
    const r = await reg("pw@test.dev");
    await forgotPassword(db, "pw@test.dev");
    expect(mail.sent).toHaveLength(1);
    const token = /token=([\w-]+)/.exec(mail.sent[0]!.text)![1]!;
    await fails(resetPassword(db, token, "12345678"), "VALIDATION"); // mật khẩu yếu: token còn dùng được
    await resetPassword(db, token, "Moi-Mat-khau-9");
    await fails(resetPassword(db, token, "Khac-mat-khau-9"), "VALIDATION");
    await fails(refresh(db, r.tokens.refresh)); // phiên cũ bị thu hồi
    await login(db, { email: "pw@test.dev", password: "Moi-Mat-khau-9" });
    await fails(login(db, { email: "pw@test.dev", password: "Sup3r-secret" }));
  });
  it("token hết hạn bị từ chối", async () => {
    await reg("exp@test.dev");
    mail.sent.length = 0;
    await forgotPassword(db, "exp@test.dev", new Date(Date.now() - 3600_000));
    const token = /token=([\w-]+)/.exec(mail.sent[0]!.text)![1]!;
    await fails(resetPassword(db, token, "Moi-Mat-khau-9"), "VALIDATION");
  });
});

describe("Google (US-1.4)", () => {
  it("tạo mới hoặc liên kết theo email đã xác minh; email chưa xác minh bị từ chối", async () => {
    const g = await loginWithGoogle(db, { email: "gg@test.dev", email_verified: true, name: "Gia Bao" });
    expect(g.user.auth_providers).toContain("google");
    const again = await loginWithGoogle(db, { email: "GG@test.dev", email_verified: true });
    expect(String(again.user._id)).toBe(String(g.user._id));
    await reg("link@test.dev");
    const l = await loginWithGoogle(db, { email: "link@test.dev", email_verified: true });
    expect(l.user.auth_providers).toContain("google");
    await fails(loginWithGoogle(db, { email: "no@test.dev", email_verified: false }), "UNAUTHENTICATED");
  });
});

describe("xuất & xóa tài khoản (US-1.10)", () => {
  it("xuất không chứa password_hash; xóa cần đúng mật khẩu, ẩn danh hóa, giữ sổ cái, không đăng nhập lại được", async () => {
    const r = await reg("del@test.dev");
    const data = await exportData(db, r.user._id);
    expect(JSON.stringify(data)).not.toContain("password_hash");
    expect((data.profile as { email: string }).email).toBe("del@test.dev");
    await fails(deleteAccount(db, r.user._id, { password: "sai" }), "FORBIDDEN");
    await deleteAccount(db, r.user._id, { password: "Sup3r-secret" });
    const u = (await db.c.users.findOne({ _id: r.user._id }))!;
    expect(u.deleted_at).toBeTruthy();
    expect(u.email).toMatch(/@deleted\.invalid$/);
    await fails(login(db, { email: "del@test.dev", password: "Sup3r-secret" }));
    await fails(refresh(db, r.tokens.refresh));
  });
  it("tài khoản Google xóa bằng cách nhập lại email", async () => {
    const g = await loginWithGoogle(db, { email: "gdel@test.dev", email_verified: true });
    await fails(deleteAccount(db, g.user._id, { confirm_email: "khac@test.dev" }), "FORBIDDEN");
    await deleteAccount(db, g.user._id, { confirm_email: "GDEL@test.dev" });
  });
});

void makeUser;
