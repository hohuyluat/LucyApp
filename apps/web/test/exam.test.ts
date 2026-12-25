import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ObjectId } from "mongodb";
import { DEFAULT_CONFIG, ExamBankSchema } from "@lucy/schemas";
import { EXAM_SECTIONS } from "@lucy/game-engine";
import raw from "@/content/exam.json";
import { exportData } from "@/server/account";
import { examInfo, examTasks, finishExam, startExam, type ExamStart } from "@/server/exam";
import { examCredits } from "@/server/exam-bank";
import { reconcileWallets } from "@/server/wallet";
import type { Database, UserDoc } from "@/server/db";
import { dropTestDb, makeTestDb, makeUser } from "./helpers";

let db: Database;
beforeAll(async () => { db = await makeTestDb(); });
afterAll(async () => { await dropTestDb(db); });

const E = DEFAULT_CONFIG.exam, NOW = new Date("2027-01-10T03:00:00Z"), at = (min: number) => new Date(NOW.getTime() + min * 60_000);
const fresh = async (u: UserDoc) => (await db.c.users.findOne({ _id: u._id }))!;
const keyOf = async (s: ExamStart) => (await db.c.exam_runs.findOne({ _id: new ObjectId(s.run_id) }))!.key;
/** Đúng `right` câu đầu, còn lại chọn sai. */
const answers = async (s: ExamStart, right = s.total) => (await keyOf(s)).map((k, i) => ({ qid: k.qid, pick: i < right ? k.answer : (k.answer + 1) % k.order.length }));

describe("kho đề", () => {
  const bank = ExamBankSchema.parse(raw), questions = bank.items.flatMap((i) => i.questions.map((q) => ({ i, q })));
  it("đúng khuôn, đủ 7 Part và 8 dạng Nói/Viết, mã không trùng", () => {
    expect(new Set(bank.items.map((i) => i.part))).toEqual(new Set([1, 2, 3, 4, 5, 6, 7]));
    expect(new Set(bank.tasks.map((t) => t.kind)).size).toBe(8);
    const ids = [...bank.items, ...bank.tasks].map((x) => x.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it("mọi mẩu có giấy phép và ghi công; ảnh ghi tên tác giả", () => {
    for (const x of [...bank.items, ...bank.tasks]) for (const s of [x.source, ...(x.photo ? [x.photo.source] : [])]) { expect(s.license, x.id).toMatch(/^CC (BY|BY-SA) \d|^CC BY 2\.0 FR|^OGL v3\.0$/); expect(s.attribution.length, x.id).toBeGreaterThan(10); }
    for (const x of [...bank.items, ...bank.tasks]) if (x.photo) expect(x.photo.source.attribution).toMatch(/^Ảnh: \S/);
    expect(examCredits().length).toBeGreaterThan(5);
  });
  it("Part nào ra đúng dạng của Part đó", () => {
    for (const { i, q } of questions) {
      expect(q.options.length, i.id).toBe(i.part === 2 ? 3 : 4);
      if (i.part <= 4) expect(i.part === 1 ? !!i.photo : !!i.script?.length, i.id).toBe(true);
      if (i.part === 6 || (i.part === 7 && !i.table)) expect(i.passage?.length, i.id).toBeGreaterThan(60);
      if (i.table) expect([i.part, i.passage, i.table.rows.length >= 4], i.id).toEqual([7, undefined, true]);
      // dẫn chứng phải tìm thấy trong bài, để phần chữa tô được
      if (q.evidence && i.table) expect(i.table.rows.map((r) => r[0]), i.id).toContain(q.evidence);
      if (q.evidence && i.part === 7 && i.passage) expect(i.passage, i.id).toContain(q.evidence);
      if (i.part === 5) expect(q.q, i.id).toContain("_____");
      if (i.part === 6) expect(i.passage, i.id).toContain("[1]");
    }
  });
  it("đủ ít nhất 15 đề thật cho mỗi Part (5 đề/tháng trong 3 tháng)", () => {
    const real: Record<number, number> = { 1: 6, 2: 25, 3: 39, 4: 30, 5: 30, 6: 16, 7: 54 };
    for (const [p, n] of Object.entries(real)) expect(questions.filter(({ i }) => i.part === Number(p)).length / n, `Part ${p}`).toBeGreaterThanOrEqual(15);
  });
  it("Part 6 có dạng chọn câu điền vào đoạn; bài của GOV.UK ghi đúng giấy phép", () => {
    const six = bank.items.filter((i) => i.part === 6), pick = six.flatMap((i) => i.questions.filter((q) => q.q).map((q) => ({ i, q })));
    expect(pick.length).toBeGreaterThan(40);
    for (const { i, q } of pick) { expect(q.q).toMatch(/^Which sentence best fits blank \[\d\]\?$/); for (const o of q.options) expect(i.passage, i.id).not.toContain(o); }
    for (const i of bank.items.filter((x) => x.source.type === "GOVUK")) expect(i.source.attribution).toContain("Contains public sector information licensed under the Open Government Licence v3.0");
  });
  it("đáp án trải đều các vị trí, không dồn vào một chữ cái", () => {
    const four = questions.filter(({ q }) => q.options.length === 4), by = [0, 1, 2, 3].map((k) => four.filter(({ q }) => q.answer === k).length / four.length);
    for (const share of by) { expect(share).toBeGreaterThan(0.15); expect(share).toBeLessThan(0.35); }
  });
});

describe("luyện đề ở server", () => {
  it("phát đề cho mọi phần và mọi mức thời gian; KHÔNG lộ đáp án, giải thích, bản dịch", async () => {
    const u = await makeUser(db);
    for (const section of EXAM_SECTIONS) for (const minutes of E.minutes) {
      const s = await startExam(db, u._id, { section, minutes, now: NOW });
      expect(s.total).toBeGreaterThan(5);
      expect(s.seconds_left).toBe(minutes * 60);
      for (const x of s.sets) {
        expect(Object.keys(x).filter((k) => !["id", "part", "photo", "script", "passage", "table", "questions"].includes(k))).toEqual([]);
        for (const q of x.questions) expect(Object.keys(q).sort()).toEqual(["options", "q", "qid"]);
      }
    }
    await expect(startExam(db, u._id, { section: "P5", minutes: 11, now: NOW })).rejects.toMatchObject({ code: "VALIDATION" });
  });
  it("nộp bài: chấm theo thứ tự đã xáo, có bài chữa, cộng XP/Xu và chuỗi ngày; thống kê cập nhật", async () => {
    const u = await makeUser(db), s = await startExam(db, u._id, { section: "READING", minutes: 10, now: NOW });
    const right = s.total - 2, r = await finishExam(db, u._id, { run_id: s.run_id, answers: await answers(s, right) }, at(9));
    expect(r).toMatchObject({ correct: right, total: s.total, answered: s.total, no_reward: null, xp_gained: right * E.xp_per_correct, coins_gained: right * E.coins_per_correct });
    expect(r.scaled).toBeGreaterThan(300);
    expect(r.streak!.current).toBe(1);
    const reviewed = r.review.flatMap((x) => x.questions);
    expect(reviewed).toHaveLength(s.total);
    expect(reviewed.filter((q) => q.pick === q.answer)).toHaveLength(right);
    // bài chữa chỉ đúng vào nội dung đáp án gốc, dù lựa chọn đã bị xáo
    const bank = new Map(ExamBankSchema.parse(raw).items.map((i) => [i.id, i]));
    for (const set of r.review) set.questions.forEach((q) => { const src = bank.get(set.id)!.questions[Number(q.qid.split(":")[1])]!; expect(q.options[q.answer]).toBe(src.options[src.answer]); expect(q.note).toBe(src.note); });
    expect((await fresh(u)).total_xp).toBe(right * E.xp_per_correct);
    const info = await examInfo(db, u._id, NOW);
    expect(info.recent[0]).toMatchObject({ section: "READING", correct: right });
    expect(info.sections.find((x) => x.id === "READING")).toMatchObject({ correct: right, total: s.total, done: s.total });
    expect(info.sections.find((x) => x.id === "P1")).toMatchObject({ done: 0, total: 0 });
    expect(info.rewarded_left).toBe(E.rewarded_runs_per_day - 1);
    expect((await exportData(db, u._id)).exam_runs).toHaveLength(1);
  });
  it("nộp trùng 8 lần cùng lúc: chỉ thưởng một lần, kết quả và bài chữa như nhau", async () => {
    const u = await makeUser(db), s = await startExam(db, u._id, { section: "P5", minutes: 10, now: NOW }), body = { run_id: s.run_id, answers: await answers(s) };
    const all = await Promise.all(Array.from({ length: 8 }, () => finishExam(db, u._id, body, at(5))));
    expect(all.filter((r) => !r.replayed)).toHaveLength(1);
    for (const r of all) { expect(r.correct).toBe(s.total); expect(r.review).toEqual(all[0]!.review); }
    expect((await fresh(u)).total_xp).toBe(s.total * E.xp_per_correct);
    expect(await db.c.wallet_transactions.countDocuments({ user_id: u._id, type: "EARN_EXAM" })).toBe(1);
  });
  it("nhiều lượt nộp cùng lúc không vượt số lượt có thưởng mỗi ngày", async () => {
    const u = await makeUser(db), n = E.rewarded_runs_per_day + 3;
    const runs = await Promise.all(Array.from({ length: n }, (_, i) => startExam(db, u._id, { section: "P6", minutes: 10, now: NOW, seed: i })));
    const bodies = await Promise.all(runs.map(async (s) => ({ run_id: s.run_id, answers: await answers(s) })));
    const all = await Promise.all(bodies.map((b) => finishExam(db, u._id, b, at(5))));
    expect(all.filter((r) => !r.no_reward)).toHaveLength(E.rewarded_runs_per_day);
    expect(all.filter((r) => r.no_reward === "LIMIT")).toHaveLength(3);
    expect((await fresh(u)).total_xp).toBe(all.reduce((a, r) => a + r.xp_gained, 0));
  });
  it("nộp trễ hoặc đúng quá ít: vẫn chấm nhưng không thưởng, không giữ chuỗi ngày", async () => {
    const u = await makeUser(db), a = await startExam(db, u._id, { section: "P5", minutes: 10, now: NOW });
    expect(await finishExam(db, u._id, { run_id: a.run_id, answers: await answers(a) }, at(12))).toMatchObject({ correct: a.total, no_reward: "LATE", xp_gained: 0, coins_gained: 0, streak: null });
    const b = await startExam(db, u._id, { section: "P5", minutes: 10, now: NOW });
    expect(await finishExam(db, u._id, { run_id: b.run_id, answers: await answers(b, 3) }, at(5))).toMatchObject({ correct: 3, no_reward: "LOW", xp_gained: 0 });
    const c = await startExam(db, u._id, { section: "P5", minutes: 10, now: NOW });
    expect(await finishExam(db, u._id, { run_id: c.run_id, answers: [{ qid: "lạ", pick: 0 }] }, at(5))).toMatchObject({ correct: 0, answered: 0, no_reward: "LOW" });
    expect((await fresh(u)).streak.current).toBe(0);
  });
  it("không nộp được bài của người khác; mã sai báo không tìm thấy", async () => {
    const u = await makeUser(db), other = await makeUser(db), s = await startExam(db, u._id, { section: "P2", minutes: 10, now: NOW });
    for (const run_id of [s.run_id, "x", String(new ObjectId())]) await expect(finishExam(db, other._id, { run_id, answers: [] }, NOW)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
  it("làm lại cùng Part thì gặp câu mới trước", async () => {
    const u = await makeUser(db), a = await startExam(db, u._id, { section: "P5", minutes: 20, now: NOW }), b = await startExam(db, u._id, { section: "P5", minutes: 20, now: NOW });
    const seen = new Set(a.sets.map((x) => x.id));
    expect(b.sets.some((x) => seen.has(x.id))).toBe(false);
  });
  it("Nói/Viết: phát đề có bài mẫu và không ghi gì vào DB", async () => {
    const u = await makeUser(db), count = async () => Object.fromEntries(await Promise.all((["exam_runs", "analytics_events", "wallet_transactions"] as const).map(async (c) => [c, await db.db.collection(c).countDocuments({})])));
    const before = await count(), user = await fresh(u);
    for (const mode of ["SPEAKING", "WRITING"] as const) for (const m of E.minutes) expect((await examTasks(db, mode, m)).tasks.length).toBeGreaterThan(3);
    await expect(examTasks(db, "SPEAKING", 7)).rejects.toMatchObject({ code: "VALIDATION" });
    expect(await count()).toEqual(before);
    expect(await fresh(u)).toEqual(user);
  });
  it("ví khớp sổ cái sau mọi lượt", async () => { expect(await reconcileWallets(db)).toEqual([]); });
});
