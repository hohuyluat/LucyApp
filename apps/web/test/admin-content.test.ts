import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readSheet } from "read-excel-file/node";
import { parseCsv } from "@lucy/content";
import { importWords, IMPORT_COLUMNS } from "@/server/import";
import { bulkPublish, markReviewed } from "@/server/content";
import { createAccount, deleteByAdmin, listUsers, resetPasswordByAdmin, setLocked, updateAccount } from "@/server/accounts";
import { login, refresh } from "@/server/auth";
import { getConfig } from "@/server/config";
import { startArcade } from "@/server/arcade";
import { setRole } from "@/server/admin";
import type { Database } from "@/server/db";
import { dropTestDb, makeTestDb, makeUser } from "./helpers";

let db: Database;
beforeAll(async () => { db = await makeTestDb(); });
afterAll(async () => { await dropTestDb(db); });

const names = ["alpha", "bravo", "cargo", "delta", "eagle", "falcon", "garden", "harbor", "island", "jacket", "kettle", "ladder", "magnet", "needle", "orange", "pencil", "quartz", "rocket"];
const rows = (words: string[], zone = "TOEIC") => words.map((w, i) => ({ word: w, pos: "noun", meaning_vi: `nghĩa ${w}`, zone, difficulty: String((i % 5) + 1), example_en: `This is the ${w} here.`, example_vi: `Đây là ${w}.` }));
const input = (r: Record<string, string>[], dry_run = false) => ({ rows: r, license: "tự biên soạn", attribution: "Người soạn", dry_run });

describe("nhập từ vựng (US-8.9)", () => {
  it("chạy thử không ghi; nhập thật tạo bản nháp, thêm vùng TOEIC, báo lỗi từng dòng và từ lẻ", async () => {
    const actor = (await makeUser(db))._id;
    const data = [...rows(names), { ...rows(["zebra"])[0]!, example_en: "Too short." }, { ...rows(["yacht"])[0]!, pos: "xyz" }];
    const dry = await importWords(db, actor, input(data, true));
    expect(dry).toMatchObject({ dry_run: true, words_added: 15, total_rows: 20 });
    expect(dry.errors.map((e) => e.line)).toEqual([20, 21]);
    expect(dry.leftovers.TOEIC).toHaveLength(3);
    expect(await db.c.lessons.countDocuments()).toBe(0);

    const real = await importWords(db, actor, input(data));
    const lesson = (await db.c.lessons.findOne({ lesson_id: real.lessons[0]!.lesson_id }))!;
    expect(lesson.is_published).toBe(false);
    expect(lesson.words[0]!.source).toMatchObject({ type: "UPLOAD", attribution: "Người soạn" });
    expect((await getConfig(db)).zones.map((z) => z.zone_id)).toContain("TOEIC");
    expect(await db.c.word_bank.countDocuments({ lesson_id: { $ne: "WORLD" } })).toBe(15);

    // tải lại cùng file + thêm từ cho đủ 15: từ cũ bỏ qua, bài mới không ghi đè bài cũ
    const more = names.map((n) => `${n}x`).slice(0, 12);
    const again = await importWords(db, actor, input([...data.slice(0, 18), ...rows(more)]));
    expect(again.duplicates).toHaveLength(15);
    expect(again.lessons).toHaveLength(1);
    expect(again.lessons[0]!.lesson_id).not.toBe(lesson.lesson_id);
  });

  it("từ chối file thiếu cột hoặc không ghi giấy phép", async () => {
    const actor = (await makeUser(db))._id;
    await expect(importWords(db, actor, input([{ word: "a" }]))).rejects.toThrow(/Thiếu cột/);
    await expect(importWords(db, actor, { ...input(rows(["omega"])), license: " " })).rejects.toThrow(/giấy phép/);
  });

  it("phát hành hàng loạt: không tự duyệt — bài chưa rà checklist bị từ chối, bài đã rà thì phát hành được", async () => {
    const actor = (await makeUser(db))._id;
    const ids = (await db.c.lessons.find({}).toArray()).map((l) => l.lesson_id);
    const blocked = await bulkPublish(db, actor, ids, true);
    expect(blocked.done).toEqual([]);
    expect(blocked.failed.every((f) => /Chưa duyệt/.test(f.message))).toBe(true);
    // người duyệt rà từng bài rồi mới phát hành hàng loạt
    const all = Object.fromEntries(["meaning", "pos", "examples", "cloze", "image", "audio", "license"].map((k) => [k, true]));
    for (const id of ids) await markReviewed(db, actor, id, all);
    const r = await bulkPublish(db, actor, [...ids, "L999"], true);
    expect(r.done).toEqual(ids);
    expect(r.failed.map((f) => f.lesson_id)).toEqual(["L999"]);
    const player = await makeUser(db);
    expect((await startArcade(db, player._id, "MONSTER", { seed: 1 })).rounds).toHaveLength(10);
  });

  it("file mẫu Excel và CSV đúng cột mà bộ nhập yêu cầu", async () => {
    const dir = resolve(import.meta.dirname, "../public/templates");
    expect(parseCsv(readFileSync(`${dir}/lucy-tu-vung-mau.csv`, "utf8"))[0]).toEqual([...IMPORT_COLUMNS]);
    expect((await readSheet(`${dir}/lucy-tu-vung-mau.xlsx`))[0]).toEqual([...IMPORT_COLUMNS]);
  });
});

describe("quản lý tài khoản (US-8.10)", () => {
  it("tạo, khóa (chặn đăng nhập + làm mới phiên), mở khóa, đặt lại mật khẩu, xóa", async () => {
    const admin = (await makeUser(db))._id;
    const made = await createAccount(db, admin, { email: "Hoc.Vien@test.dev", display_name: "Học viên" });
    const id = (await db.c.users.findOne({ email: "hoc.vien@test.dev" }))!._id;
    const session = await login(db, { email: "hoc.vien@test.dev", password: made.password });

    await setLocked(db, admin, id, true, "spam nhiều lần");
    await expect(login(db, { email: "hoc.vien@test.dev", password: made.password })).rejects.toThrow(/khóa/);
    await expect(login(db, { email: "hoc.vien@test.dev", password: "sai-mat-khau" })).rejects.toThrow(/không đúng/);
    await expect(refresh(db, session.tokens.refresh)).rejects.toThrow();
    expect((await listUsers(db, { status: "locked" })).users.map((u) => u.email)).toEqual(["hoc.vien@test.dev"]);

    await setLocked(db, admin, id, false, "đã xác minh lại");
    const reset = await resetPasswordByAdmin(db, admin, id, "người dùng quên");
    await expect(login(db, { email: "hoc.vien@test.dev", password: made.password })).rejects.toThrow();
    await login(db, { email: "hoc.vien@test.dev", password: reset.password });
    await updateAccount(db, admin, id, { display_name: "Tên mới", toeic_target: 700 });
    expect((await listUsers(db, { q: "tên mới" })).total).toBe(1);
    expect((await listUsers(db, { q: ".*" })).total).toBe(0);

    await expect(deleteByAdmin(db, admin, id, "sai@test.dev", "yêu cầu xóa")).rejects.toThrow(/không khớp/);
    await deleteByAdmin(db, admin, id, "hoc.vien@test.dev", "yêu cầu xóa");
    expect((await db.c.users.findOne({ _id: id }))!.email).toMatch(/@deleted\.invalid$/);
    const log = await db.c.admin_audit_logs.find({ target: String(id) }).toArray();
    expect(log.map((l) => l.action)).toEqual(expect.arrayContaining(["account.create", "account.lock", "account.reset_password", "account.delete"]));
    expect(JSON.stringify(log)).not.toContain(reset.password);
  });

  it("không đụng được tài khoản admin", async () => {
    const admin = (await makeUser(db))._id;
    const other = await makeUser(db);
    await setRole(db, other.email, "admin");
    await expect(setLocked(db, admin, other._id, true, "thử khóa admin")).rejects.toThrow(/quản trị/);
    await expect(resetPasswordByAdmin(db, admin, other._id, "thử đổi mật khẩu")).rejects.toThrow(/quản trị/);
  });
});
