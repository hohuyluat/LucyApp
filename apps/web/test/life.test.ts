import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { ObjectId } from "mongodb";
import { commandOf, COMMANDS, gameClock, keyOf, LIFE_ACTS, localDate, NPCS, STREET, streetById, scenesFor, WEATHER_MS } from "@lucy/game-engine";
import { DEFAULT_CONFIG } from "@lucy/schemas";
import { lifeAct, lifeClaim, lifeCommand, lifeFinish, lifeStart, lifeState, lifeTouch, lifeWorld } from "@/server/life";
import { BANK_WORDS, quizItems, roomVocabulary, WORLD, WORLD_LESSON, worldCredits, worldWord } from "@/server/world";
import { arcadeInfo, finishArcade, startArcade } from "@/server/arcade";
import { exportData } from "@/server/account";
import { TOPICS } from "@/server/topics";
import { reconcileWallets } from "@/server/wallet";
import type { Database } from "@/server/db";
import type { OrdersStart, QuizStart, StreetStart, TalkStart } from "@/lib/life";
import { dropTestDb, makeTestDb, makeUser } from "./helpers";

const ZONES = DEFAULT_CONFIG.zones.map((z) => z.zone_id);
let db: Database;
beforeAll(async () => { db = await makeTestDb({ lessons: true }); });
afterAll(async () => { await dropTestDb(db); });
const coins = async (id: ObjectId) => (await db.c.users.findOne({ _id: id }))!.wallet.coins;
let k = 0; const key = () => `test-key-${++k}`;
const right = (s: TalkStart | QuizStart | OrdersStart | StreetStart) => (s.kind === "STREET" ? streetById(s.scene)!.steps.map((x, i) => ({ qid: String(i + 1), value: x.say })) : s.kind === "ORDERS" ? s.orders.map((o) => ({ qid: o.qid, value: commandOf(o.id, o.x)!.say })) : s.kind === "TALK" ? s.turns.filter((t) => t.who === "you").map((t) => ({ qid: t.qid, value: t.en })) : s.questions.map((q) => ({ qid: q.qid, value: q.answer })));

describe("nội dung của thế giới sống", () => {
  it("mọi từ, câu ví dụ và câu thoại đều có nguồn mở do người viết", () => {
    for (const c of worldCredits()) { expect(c.license).toMatch(/^CC (BY|BY-SA|0)/); expect(c.attribution.trim()).not.toBe(""); expect(JSON.stringify(c)).not.toMatch(/DEV-FIXTURE/); }
    for (const s of WORLD.scenes) for (const l of s.turns) { expect(l.src, s.id).toMatch(/^(T\d+|WV)$/); expect(l.en.trim()).not.toBe(""); expect(l.vi.trim()).not.toBe(""); }
  });
  it("mỗi nơi đều có đồ vật để chạm, mỗi cư dân đều có chuyện để nói ở mọi thời điểm", () => {
    for (const p of ["TOWN", "HOME", ...ZONES]) expect(WORLD.places[p]!.filter((w) => worldWord(w)).length, p).toBeGreaterThanOrEqual(5);
    for (const place of ["TOWN", ...NPCS.map((n) => n.work)]) for (let i = 0; i < 40; i++) expect(scenesFor(WORLD.scenes, place, i * WEATHER_MS), place).not.toHaveLength(0);
  });
  it("việc hằng ngày chỉ dùng từ có trong kho", () => { for (const a of LIFE_ACTS) for (const w of a.words) expect(worldWord(w), `${a.id}: ${w}`).toBeTruthy(); });
  it("phòng nào cũng đủ dạng câu hỏi; đáp án duy nhất, câu khuyết lấy nguyên từ bài đọc", () => {
    for (const z of ZONES) {
      const items = quizItems(z), kinds = new Set(items.map((i) => i.kind)), text = TOPICS[z]!.articles.flatMap((a) => a.text).join("\n");
      expect(kinds, z).toContain("CLOZE"); expect(kinds, z).toContain("READING"); expect(kinds, z).toContain("MEANING");
      expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
      for (const i of items) {
        expect(i.wrong, i.id).not.toContain(i.answer);
        if (i.kind === "CLOZE") { expect(i.prompt.split("_____")).toHaveLength(2); expect(text).toContain(i.prompt.replace("_____", i.answer)); }
        if (i.kind === "READING") expect(text).toContain(i.answer);
      }
    }
    expect(ZONES.filter((z) => quizItems(z).some((i) => i.kind === "PHOTO")).length).toBeGreaterThanOrEqual(6);
  });
});

describe("API thế giới sống", () => {
  it("chạm vật: ghi từ có thật, đưa vào lịch ôn, tính vào nhiệm vụ của phòng; giới hạn mỗi ngày", async () => {
    const u = await makeUser(db);
    const s = await lifeTouch(db, u._id, { place: "HOTEL", words: ["Bed", "pillow", "khong-co-tu-nay"] });
    expect(s.today.words).toBe(2);
    expect(s.rooms.find((r) => r.zone === "HOTEL")!.tasks.find((t) => t.id === "hear")!.done).toBe(2);
    expect(await db.c.user_word_progress.countDocuments({ user_id: u._id })).toBe(2);
    const many = BANK_WORDS.map((w) => w.word);
    for (let i = 0; i < 40; i += 10) await lifeTouch(db, u._id, { place: "TOWN", words: many.slice(i, i + 10) });
    expect(await db.c.user_word_progress.countDocuments({ user_id: u._id })).toBe(DEFAULT_CONFIG.life.new_words_per_day);
    await expect(lifeTouch(db, u._id, { place: "HOTEL", words: [], article: "Không có" })).rejects.toThrow();
  });
  it("request đầu tiên chạy song song không tạo hai trạng thái", async () => {
    const u = await makeUser(db);
    await Promise.all([lifeState(db, u._id), lifeState(db, u._id), lifeTouch(db, u._id, { place: "TOWN", words: ["tree"] }), lifeTouch(db, u._id, { place: "TOWN", words: ["flower"] })]);
    expect(await db.c.life_states.countDocuments({ user_id: u._id })).toBe(1);
    expect((await lifeState(db, u._id)).today.words).toBe(2);
  });
  it("gọi món trừ Xu một lần dù gửi song song cùng khóa; thiếu Xu thì không ăn được", async () => {
    const u = await makeUser(db, { coins: 10 }), id = key(), before = (await lifeState(db, u._id)).needs.food;
    const all = await Promise.all(Array.from({ length: 5 }, () => lifeAct(db, u._id, { act: "EAT_SOUP", key: id })));
    expect(await coins(u._id)).toBe(2);
    for (const s of all) expect(s.needs.food).toBeGreaterThan(before);
    await expect(lifeAct(db, u._id, { act: "EAT_FISH", key: key() })).rejects.toMatchObject({ code: "INSUFFICIENT_FUNDS" });
    await expect(lifeAct(db, u._id, { act: "FLY_AWAY", key: key() })).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect((await lifeState(db, u._id)).today.act).toBe(1);
    expect(await reconcileWallets(db)).toEqual([]);
  });
  it("ra lệnh bằng tiếng Anh: server tự hiểu câu, áp đúng việc một lần dù gửi song song; câu lạ thì từ chối", async () => {
    const u = await makeUser(db), was = (await lifeState(db, u._id)).needs, id = key();
    const all = await Promise.all(Array.from({ length: 5 }, () => lifeCommand(db, u._id, { text: "please eat the bannana", key: id })));
    const gain = commandOf("EAT", "banana")!.effect.food!;
    for (const s of all) expect(s.needs.food).toBeCloseTo(was.food + gain, 0);
    expect(await db.c.life_runs.countDocuments({ user_id: u._id, kind: "ACT" })).toBe(1);
    const s = await lifeCommand(db, u._id, { text: "Turn on the TV.", key: key() });
    expect(s.today).toMatchObject({ act: 2 }); expect(s.today.words).toBeGreaterThanOrEqual(4);
    expect(await coins(u._id)).toBe(0);
    for (const text of ["ăn chuối", "eat the sofa", "asdf qwer"]) await expect(lifeCommand(db, u._id, { text, key: key() }), text).rejects.toMatchObject({ code: "VALIDATION" });
    // mọi từ trong câu lệnh đều có thẻ nghĩa
    expect([...new Set(COMMANDS.flatMap((c) => c.words))].filter((w) => !worldWord(w))).toEqual([]);
  });
  it("thử thách ra lệnh: chấm theo ý câu ở server, thưởng một lần khi nộp song song, từ sai vào lịch ôn", async () => {
    const u = await makeUser(db), s = await lifeStart(db, u._id, { kind: "ORDERS" }, new Date(), 11) as OrdersStart, n = DEFAULT_CONFIG.life.order_questions;
    expect(s.orders).toHaveLength(n); expect(new Set(s.orders.map(keyOf)).size).toBe(n);
    const answers = right(s).map((a, i) => (i === 0 ? { ...a, value: "I don't know" } : { ...a, value: `Please ${a.value.toLowerCase()}` }));
    const all = await Promise.all(Array.from({ length: 5 }, () => lifeFinish(db, u._id, { run_id: s.run_id, answers })));
    expect(all.filter((r) => !r.replayed)).toHaveLength(1);
    expect(all[0]).toMatchObject({ kind: "ORDERS", correct: n - 1, total: n, rewarded: true, coins_gained: (n - 1) * DEFAULT_CONFIG.life.coins_per_correct });
    expect(all[0]!.results[0]).toMatchObject({ correct: false, answer: commandOf(s.orders[0]!.id, s.orders[0]!.x)!.say });
    expect(await coins(u._id)).toBe((n - 1) * DEFAULT_CONFIG.life.coins_per_correct); expect((await lifeState(db, u._id)).today.act).toBe(1);
    expect(await db.c.user_word_progress.countDocuments({ user_id: u._id })).toBeGreaterThan(0);
    const other = await makeUser(db); await expect(lifeFinish(db, other._id, { run_id: s.run_id, answers })).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await reconcileWallets(db)).toEqual([]);
  });
  it("nhu cầu giảm theo thời gian và sang ngày mới thì làm lại mục tiêu", async () => {
    const u = await makeUser(db), now = new Date();
    await lifeAct(db, u._id, { act: "SLEEP", key: key() }, now);
    const later = await lifeState(db, u._id, new Date(now.getTime() + 30 * 3_600_000));
    expect(later.needs.energy).toBe(15); expect(later.mood).toBe("TIRED"); expect(later.today).toMatchObject({ act: 0, words: 0 });
  });
  it("nói chuyện: server chấm lại, thưởng một lần khi nộp song song, tình bạn tăng", async () => {
    const u = await makeUser(db), s = await lifeStart(db, u._id, { kind: "TALK", npc: "MIA", place: "HOTEL" }) as TalkStart;
    const n = s.turns.filter((t) => t.who === "you").length;
    const all = await Promise.all(Array.from({ length: 5 }, () => lifeFinish(db, u._id, { run_id: s.run_id, answers: right(s) })));
    expect(all.filter((r) => !r.replayed)).toHaveLength(1);
    expect(all[0]).toMatchObject({ correct: n, total: n, rewarded: true, coins_gained: n * DEFAULT_CONFIG.life.coins_per_correct });
    expect(await coins(u._id)).toBe(n * DEFAULT_CONFIG.life.coins_per_correct);
    expect((await lifeState(db, u._id)).friends.MIA).toBe(1);
    // nói lại thì gặp cảnh khác; nộp bừa không được tính là đã nói chuyện
    const again = await lifeStart(db, u._id, { kind: "TALK", npc: "MIA", place: "HOTEL" }) as TalkStart;
    expect(again.turns[1]!.en).not.toBe(s.turns[1]!.en);
    const bad = await lifeFinish(db, u._id, { run_id: again.run_id, answers: [{ qid: "1", value: "correct" }] });
    expect(bad).toMatchObject({ correct: 0, coins_gained: 0, rewarded: false }); expect(bad.state.today.talk).toBe(1);
    await expect(lifeStart(db, u._id, { kind: "TALK", npc: "MIA", place: "AIRPORT" })).rejects.toMatchObject({ code: "NOT_FOUND" });
    const other = await makeUser(db);
    await expect(lifeFinish(db, other._id, { run_id: s.run_id, answers: [] })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
  it("chỉ N lượt đầu mỗi ngày có thưởng, kể cả nộp song song", async () => {
    const u = await makeUser(db), max = DEFAULT_CONFIG.life.rewarded_runs_per_day;
    const runs = [];
    for (let i = 0; i < max + 2; i++) runs.push(await lifeStart(db, u._id, { kind: "TALK", npc: "LEO", place: "TOWN" }));
    const all = await Promise.all(runs.map((s) => lifeFinish(db, u._id, { run_id: s.run_id, answers: right(s) })));
    expect(all.filter((r) => r.rewarded)).toHaveLength(max);
    expect((await lifeState(db, u._id)).rewarded_left).toBe(0);
    expect(await reconcileWallets(db)).toEqual([]);
  });
  it("tình huống ngoài phố: server chấm lại từng bước, nộp song song chỉ trả một lần, câu bẫy không được điểm, xoay vòng", async () => {
    const u = await makeUser(db), before = await coins(u._id), s = await lifeStart(db, u._id, { kind: "STREET" }) as StreetStart;
    expect(s.scene).toBe(STREET[0]!.id);
    const all = await Promise.all([1, 2, 3, 4].map(() => lifeFinish(db, u._id, { run_id: s.run_id, answers: right(s) })));
    expect(all.filter((r) => !r.replayed)).toHaveLength(1); for (const r of all) expect(r).toMatchObject({ kind: "STREET", correct: 4, total: 4, rewarded: true });
    expect(await coins(u._id) - before).toBe(all[0]!.coins_gained); expect(await db.c.wallet_transactions.countDocuments({ user_id: u._id, type: "EARN_LIFE" })).toBe(1);
    const n = await lifeStart(db, u._id, { kind: "STREET" }) as StreetStart; expect(n.scene).toBe(STREET[1]!.id);
    const p = await lifeStart(db, u._id, { kind: "STREET", scene: "CROSS" }) as StreetStart, steps = STREET[0]!.steps;
    const r = await lifeFinish(db, u._id, { run_id: p.run_id, answers: [{ qid: "1", value: STREET[0]!.traps[0]!.say }, { qid: "1", value: steps[0]!.say }, { qid: "2", value: steps[3]!.say }, { qid: "3", value: steps[2]!.say }] });
    expect(r.results.map((x) => x.correct)).toEqual([false, false, true, false]); expect(r.results[0]!.answer).toBe(steps[0]!.say);
    await expect(lifeStart(db, u._id, { kind: "STREET", scene: "???" })).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await reconcileWallets(db)).toEqual([]);
  });
  it("làm sai từ trong đề thì từ đó phải ôn lại; làm đúng nhiều lần trong ngày không lên bậc", async () => {
    const u = await makeUser(db), at = new Date(Date.now() - 5 * 86_400_000);
    let s = await lifeStart(db, u._id, { kind: "QUIZ", place: "RESTAURANT" }, at, 5) as QuizStart;
    await lifeFinish(db, u._id, { run_id: s.run_id, answers: right(s) }, at);
    const had = await db.c.user_word_progress.find({ user_id: u._id }).toArray();
    expect(had.length).toBeGreaterThan(0);
    s = await lifeStart(db, u._id, { kind: "QUIZ", place: "RESTAURANT" }, at, 5) as QuizStart;
    await lifeFinish(db, u._id, { run_id: s.run_id, answers: right(s) }, at);
    expect((await db.c.user_word_progress.find({ user_id: u._id }).toArray()).map((p) => p.level)).toEqual(had.map(() => 0));
    s = await lifeStart(db, u._id, { kind: "QUIZ", place: "RESTAURANT" }, new Date(), 5) as QuizStart;
    await lifeFinish(db, u._id, { run_id: s.run_id, answers: right(s) });
    expect((await db.c.user_word_progress.find({ user_id: u._id }).toArray()).every((p) => p.level === 1)).toBe(true);
    s = await lifeStart(db, u._id, { kind: "QUIZ", place: "RESTAURANT" }, new Date(), 5) as QuizStart;
    await lifeFinish(db, u._id, { run_id: s.run_id, answers: [] });
    expect((await db.c.user_word_progress.find({ user_id: u._id }).toArray()).every((p) => p.level === 0 && p.wrong_count === 1)).toBe(true);
  });
  it("con dấu: chưa đủ việc thì từ chối; nhận song song chỉ trả một lần; đủ mọi phòng tặng cúp", async () => {
    const u = await makeUser(db), g = DEFAULT_CONFIG.life.room;
    await expect(lifeClaim(db, u._id, { kind: "STAMP", zone: "HOTEL" })).rejects.toMatchObject({ code: "VALIDATION" });
    for (const z of ZONES) {
      await lifeTouch(db, u._id, { place: z, words: [...roomVocabulary(z)].slice(0, 10), article: TOPICS[z]!.articles[0]!.title });
      const npc = NPCS.find((n) => n.work === z)!.id;
      const talk = await lifeStart(db, u._id, { kind: "TALK", npc, place: z }), quiz = await lifeStart(db, u._id, { kind: "QUIZ", place: z });
      await lifeFinish(db, u._id, { run_id: talk.run_id, answers: right(talk) });
      const r = await lifeFinish(db, u._id, { run_id: quiz.run_id, answers: right(quiz) });
      expect(r.state.rooms.find((x) => x.zone === z), z).toMatchObject({ ready: true, stamped: false });
      const claims = await Promise.all([1, 2, 3].map(() => lifeClaim(db, u._id, { kind: "STAMP", zone: z })));
      expect(claims.map((c) => c.coins).sort((a, b) => a - b)).toEqual([0, 0, g.coins]);
      if (z === ZONES.at(-1)) expect(claims.filter((c) => c.gift?.granted === 1)).toHaveLength(1);
    }
    expect(await db.c.wallet_transactions.countDocuments({ user_id: u._id, type: "EARN_STAMP" })).toBe(ZONES.length);
    expect((await db.c.user_inventory.findOne({ user_id: u._id, sku: "ROOM_TROPHY" }))?.quantity).toBe(1);
    // cũng đã đủ việc hôm nay trừ phần hành động
    await expect(lifeClaim(db, u._id, { kind: "DAILY" })).rejects.toMatchObject({ code: "VALIDATION" });
    for (const act of ["SLEEP", "WASH", "READ"]) await lifeAct(db, u._id, { act, key: key() });
    const daily = await Promise.all([1, 2, 3].map(() => lifeClaim(db, u._id, { kind: "DAILY" })));
    expect(daily.map((c) => c.coins).sort((a, b) => a - b)).toEqual([0, 0, DEFAULT_CONFIG.life.daily.coins]);
    expect(await reconcileWallets(db)).toEqual([]);
    const dump = await exportData(db, u._id);
    expect(dump.life_state).toBeTruthy(); expect(dump.life_runs.length).toBeGreaterThan(0);
  }, 60_000);
  it("cúp là quà, không bán trong cửa hàng", async () => { expect(await db.c.shop_items.findOne({ sku: "ROOM_TROPHY" })).toMatchObject({ is_active: false, type: "DECOR" }); });
  it("trò chơi dùng được từ của mọi phòng đã mở, không có hai từ trùng chữ trong một lượt", async () => {
    const u = await makeUser(db, { level: 30 }), info = await arcadeInfo(db, u._id);
    for (const z of ZONES) expect(info.topics.find((t) => t.id === z)!.words, z).toBeGreaterThanOrEqual(6);
    const s = await startArcade(db, u._id, "MONSTER", { zone: "AIRPORT" });
    expect(s.rounds.length).toBeGreaterThanOrEqual(4);
    expect(await finishArcade(db, u._id, { run_id: s.run_id, answers: s.rounds.map((r) => ({ rid: r.rid, value: r.answer })) })).toMatchObject({ correct: s.rounds.length });
    for (let i = 0; i < 5; i++) { const all = await startArcade(db, u._id, "MONSTER"); const run = await db.c.arcade_runs.findOne({ user_id: u._id }, { sort: { started_at: -1 } }); const words = (await db.c.word_bank.find({ word_id: { $in: run!.word_ids } }).toArray()).map((w) => w.word.toLowerCase()); expect(new Set(words).size).toBe(words.length); expect(all.rounds.length).toBeGreaterThan(0); }
    expect(await db.c.word_bank.countDocuments({ lesson_id: WORLD_LESSON })).toBe(BANK_WORDS.length);
  });
  it("danh sách từ cho giao diện gọn nhẹ và đủ nghĩa", () => {
    const w = lifeWorld();
    expect(w.words.every((x) => x.meaning_vi && x.word)).toBe(true);
    expect(JSON.stringify(w).length).toBeLessThan(80_000);
    expect(localDate(new Date(), "Asia/Ho_Chi_Minh")).toMatch(/^\d{4}/); expect(gameClock(Date.now()).hour).toBeLessThan(24);
  });
});
