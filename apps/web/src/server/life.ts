import { ObjectId, type ClientSession } from "mongodb";
import {
  actById, nextStreet, streetById, streetSay, applyEffect, applyReview, buildOrders, buildQuiz, COMMANDS, buildTalk, EMPTY_ROOM, enrollNewWord, FULL_NEEDS, gradeChoices, gradeOrder, isDue, keyOf, localDate, moodOf, needsAfter, newSeed, npcById, orderWord, parseCommand, pickScene, roomDone, roomTasks, scenesFor, talkAnswers,
  type Needs, type SrsProgress,
} from "@lucy/game-engine";
import type { AppConfig, LifeActBody, LifeClaimBody, LifeCommandBody, LifeFinishBody, LifeStartBody, LifeTouchBody } from "@lucy/schemas";
import type { z } from "zod";
import type { ClaimResult, LifeResult, LifeState, LifeWorld, OrdersStart, StreetStart, QuizStart, TalkStart } from "@/lib/life";
import { withTransaction, type Database, type LifeRunDoc, type LifeStateDoc, type UserDoc, type WordProgressDoc } from "./db";
import { getConfig, requireFlag } from "./config";
import { AppError } from "./errors";
import { awardProgress, trackAward } from "./progress";
import { credit, debit } from "./wallet";
import { grantItem } from "./inventory";
import { track } from "./analytics";
import { getUser } from "./users";
import { TOPICS } from "./topics";
import { bankIdOf, ensureWorld, lifeWords, quizItems, roomVocabulary, WORLD, worldWord } from "./world";

/** Số cảnh gần nhất xét để không lặp lại chuyện vừa nói. */
const RECENT_SCENES = 12;
const MAX_LIST = 80;
type Progress = LifeStateDoc["rooms"][string];
const emptyDay = (date: string): LifeStateDoc["today"] => ({ date, talks: 0, words: [], acts: [], enrolled: 0, claimed: false });
const add = (list: string[], items: readonly string[]) => [...new Set([...list, ...items])].slice(0, MAX_LIST);

/** Bảo đảm có bản ghi trạng thái TRƯỚC khi mở giao dịch: hai request đầu tiên chạy song song không đụng khóa duy nhất. */
async function ensureState(database: Database, userId: ObjectId, today: string, now: Date): Promise<void> {
  const make = () => database.c.life_states.updateOne({ user_id: userId }, { $setOnInsert: { needs: FULL_NEEDS, needs_at: now, today: emptyDay(today), rooms: {}, friends: {} } }, { upsert: true });
  await make().catch((e) => { if ((e as { code?: number }).code !== 11000) throw e; });
}
/** Trạng thái tại lúc này: nhu cầu đã giảm theo thời gian, sang ngày mới thì làm lại mục tiêu ngày. */
function settle(d: LifeStateDoc, cfg: AppConfig, today: string, now: Date): LifeStateDoc {
  return { ...d, needs: needsAfter(d.needs, now.getTime() - d.needs_at.getTime(), cfg.life.need_decay_per_hour), needs_at: now, today: d.today.date === today ? d.today : emptyDay(today) };
}
async function load(database: Database, userId: ObjectId, cfg: AppConfig, today: string, now: Date, s?: ClientSession): Promise<LifeStateDoc> {
  const d = await database.c.life_states.findOne({ user_id: userId }, { session: s });
  if (!d) throw new AppError("NOT_FOUND", "Không tìm thấy trạng thái");
  return settle(d, cfg, today, now);
}
const save = (database: Database, d: LifeStateDoc, s: ClientSession) => { const { _id: _i, user_id, ...rest } = d; return database.c.life_states.updateOne({ user_id }, { $set: rest }, { session: s }); };
const rewardedToday = (database: Database, userId: ObjectId, today: string, s?: ClientSession) => database.c.life_runs.countDocuments({ user_id: userId, local_date: today, rewarded: true }, { session: s });

async function view(database: Database, userId: ObjectId, cfg: AppConfig, d: LifeStateDoc, now: Date): Promise<LifeState> {
  const [used, decor] = await Promise.all([rewardedToday(database, userId, d.today.date), database.c.user_inventory.find({ user_id: userId, is_equipped: true, slot: /^ROOM_/ }, { projection: { sku: 1 } }).toArray()]);
  const g = cfg.life.daily, t = d.today;
  return {
    now: now.getTime(), needs: d.needs, mood: moodOf(d.needs), friends: d.friends, prices: cfg.life.prices, stamp_coins: cfg.life.room.coins, decor: decor.map((x) => x.sku),
    rewarded_left: Math.max(0, cfg.life.rewarded_runs_per_day - used),
    today: { talk: Math.min(t.talks, g.talk), words: Math.min(t.words.length, g.words), act: Math.min(t.acts.length, g.act), goals: { talk: g.talk, words: g.words, act: g.act }, coins: g.coins, done: dayDone(d, cfg), claimed: t.claimed },
    rooms: stampZones(cfg).map((z) => { const p = d.rooms[z.zone_id] ?? EMPTY_ROOM; return { zone: z.zone_id, name_vi: z.name_vi, stamped: p.stamped, ready: !p.stamped && roomDone(p, cfg.life.room), tasks: roomTasks(p, cfg.life.room) }; }),
  };
}
const dayDone = (d: LifeStateDoc, cfg: AppConfig) => d.today.talks >= cfg.life.daily.talk && d.today.words.length >= cfg.life.daily.words && d.today.acts.length >= cfg.life.daily.act;
/** Phòng có đủ bài đọc, ảnh, từ để làm nhiệm vụ. */
const stampZones = (cfg: AppConfig) => cfg.zones.filter((z) => TOPICS[z.zone_id]);

interface Ctx { cfg: AppConfig; user: UserDoc; today: string }
async function begin(database: Database, userId: ObjectId, now: Date): Promise<Ctx> {
  const cfg = await getConfig(database);
  requireFlag(cfg, "life_enabled");
  const user = await getUser(database, userId), today = localDate(now, user.settings.timezone);
  await Promise.all([ensureWorld(database), ensureState(database, userId, today, now)]);
  return { cfg, user, today };
}

export async function lifeState(database: Database, userId: ObjectId, now = new Date()): Promise<LifeState> {
  const { cfg, today } = await begin(database, userId, now);
  return view(database, userId, cfg, await load(database, userId, cfg, today, now), now);
}
export const lifeWorld = (): LifeWorld => ({ words: lifeWords(), places: WORLD.places });

/** Đưa từ mới chạm vào lịch ôn SRS, tối đa N từ/ngày để không dồn đống bài ôn. */
async function enroll(database: Database, s: ClientSession, d: LifeStateDoc, words: readonly string[], cfg: AppConfig, today: string): Promise<void> {
  const ids = [...new Set(words.map(bankIdOf).filter((x): x is string => !!x))];
  if (!ids.length || d.today.enrolled >= cfg.life.new_words_per_day) return;
  // đang dồn nhiều từ chưa ôn thì không thêm nữa (từ vẫn hiện nghĩa, vẫn tính nhiệm vụ)
  if ((await database.c.user_word_progress.countDocuments({ user_id: d.user_id, next_review_at: { $lt: today } }, { session: s, limit: cfg.review.behind_at })) >= cfg.review.behind_at) return;
  const had = new Set((await database.c.user_word_progress.find({ user_id: d.user_id, word_id: { $in: ids } }, { session: s, projection: { word_id: 1 } }).toArray()).map((x) => x.word_id));
  const fresh = ids.filter((id) => !had.has(id)).slice(0, cfg.life.new_words_per_day - d.today.enrolled);
  if (!fresh.length) return;
  const base = enrollNewWord(today);
  await database.c.user_word_progress.bulkWrite(fresh.map((word_id) => ({ updateOne: { filter: { user_id: d.user_id, word_id }, update: { $setOnInsert: { ...base, next_review_at: base.next_review_date, enrolled_at: today } }, upsert: true } })), { session: s });
  d.today.enrolled += fresh.length;
}
const roomOf = (d: LifeStateDoc, zone: string): Progress => ({ ...EMPTY_ROOM, ...d.rooms[zone] });

/** Chạm/nghe từ hoặc đọc xong một bài. Chỉ ghi nhận từ và bài có thật; không trả Xu nên gửi lặp cũng vô hại. */
export async function lifeTouch(database: Database, userId: ObjectId, b: z.infer<typeof LifeTouchBody>, now = new Date()): Promise<LifeState> {
  const { cfg, today } = await begin(database, userId, now);
  const room = TOPICS[b.place] ? roomVocabulary(b.place) : null;
  const words = [...new Set(b.words.map((w) => w.toLowerCase()))].filter((w) => worldWord(w) || room?.has(w));
  if (b.article !== undefined && !TOPICS[b.place]?.articles.some((a) => a.title === b.article)) throw new AppError("NOT_FOUND", "Không có bài này");
  const d = await withTransaction(database, async (s) => {
    const d = await load(database, userId, cfg, today, now, s);
    d.today = { ...d.today, words: add(d.today.words, words) };
    if (room) { const p = roomOf(d, b.place); d.rooms = { ...d.rooms, [b.place]: { ...p, heard: add(p.heard, words.filter((w) => room.has(w))), read: b.article ? add(p.read, [b.article]) : p.read } }; }
    await enroll(database, s, d, words, cfg, today);
    await save(database, d, s);
    return d;
  });
  return view(database, userId, cfg, d, now);
}

/** Một việc hằng ngày (ngủ, nấu ăn, gọi món…). Việc có giá trừ Xu qua ví; `key` chống gửi trùng. */
export async function lifeAct(database: Database, userId: ObjectId, b: z.infer<typeof LifeActBody>, now = new Date()): Promise<LifeState> {
  const act = actById(b.act);
  if (!act) throw new AppError("NOT_FOUND", "Không có việc này");
  return perform(database, userId, act, b.key, now);
}
/** Ra lệnh bằng tiếng Anh trong nhà: server tự hiểu lại câu rồi áp kết quả của đúng việc đó (không tốn Xu, không trả Xu). */
export async function lifeCommand(database: Database, userId: ObjectId, b: z.infer<typeof LifeCommandBody>, now = new Date()): Promise<LifeState> {
  const p = parseCommand(b.text);
  if (p.kind !== "OK") throw new AppError("VALIDATION", "Lucy chưa hiểu câu này");
  return perform(database, userId, { id: keyOf(p.cmd), place: "HOME", words: p.cmd.words, effect: p.cmd.effect }, b.key, now);
}
async function perform(database: Database, userId: ObjectId, act: { id: string; place: string; words: string[]; effect: Partial<Needs>; price?: "meal" | "drink" }, key: string, now: Date): Promise<LifeState> {
  const { cfg, today } = await begin(database, userId, now), price = act.price ? cfg.life.prices[act.price] : 0;
  const d = await withTransaction(database, async (s) => {
    const d = await load(database, userId, cfg, today, now, s);
    if (await database.c.life_runs.findOne({ user_id: userId, act_key: key }, { session: s, projection: { _id: 1 } })) return d;
    if (price > 0) await debit(database, s, { userId, amount: price, type: "SPEND_LIFE", key: `LIFE:${userId}:${key}`, ref: { act: act.id }, now });
    d.needs = applyEffect(d.needs, act.effect);
    d.today = { ...d.today, acts: add(d.today.acts, [act.id]), words: add(d.today.words, act.words) };
    if (TOPICS[act.place]) { const p = roomOf(d, act.place), own = roomVocabulary(act.place); d.rooms = { ...d.rooms, [act.place]: { ...p, heard: add(p.heard, act.words.filter((w) => own.has(w))) } }; }
    await enroll(database, s, d, act.words, cfg, today);
    // ghi trạng thái trước khi thêm dòng nhật ký: hai request cùng khóa đụng nhau ở đây và bên sau chạy lại, thấy khóa đã có
    await save(database, d, s);
    await database.c.life_runs.insertOne({ _id: new ObjectId(), user_id: userId, kind: "ACT", place: act.place, npc: null, scene_id: null, answer_key: [], act_key: key, status: "DONE", rewarded: false, local_date: today, result: { act: act.id, price }, started_at: now, completed_at: now }, { session: s });
    return d;
  });
  return view(database, userId, cfg, d, now);
}

const newRun = (userId: ObjectId, today: string, now: Date, o: Pick<LifeRunDoc, "kind" | "place" | "npc" | "scene_id" | "answer_key">): LifeRunDoc => ({ _id: new ObjectId(), user_id: userId, ...o, status: "OPEN", rewarded: false, local_date: today, result: null, started_at: now, completed_at: null });

/** Bắt đầu nói chuyện với một cư dân hoặc làm đề của phòng. Đáp án đi kèm để phản hồi tức thì; điểm do server chấm lại từ `answer_key`. */
export async function lifeStart(database: Database, userId: ObjectId, b: z.infer<typeof LifeStartBody>, now = new Date(), seed = newSeed()): Promise<TalkStart | QuizStart | OrdersStart | StreetStart> {
  const { cfg, today } = await begin(database, userId, now);
  if (b.kind === "ORDERS") {
    const orders = buildOrders(seed, cfg.life.order_questions).map((c, i) => ({ qid: String(i + 1), c }));
    const run = newRun(userId, today, now, { kind: "ORDERS", place: "HOME", npc: null, scene_id: null, answer_key: orders.map(({ qid, c }) => ({ qid, answer: keyOf(c), ...(orderWord(c) ? { word: orderWord(c)! } : {}) })) });
    await database.c.life_runs.insertOne(run);
    return { run_id: String(run._id), kind: "ORDERS", orders: orders.map(({ qid, c }) => ({ qid, id: c.id, x: c.x })) };
  }
  if (b.kind === "STREET") {
    const recent = b.scene ? [] : await database.c.life_runs.find({ user_id: userId, kind: "STREET" }, { projection: { scene_id: 1 } }).sort({ started_at: -1 }).limit(20).toArray();
    const scene = b.scene ? streetById(b.scene) : nextStreet(recent.map((r) => r.scene_id ?? ""));
    if (!scene) throw new AppError("NOT_FOUND", "Không có tình huống này");
    const run = newRun(userId, today, now, { kind: "STREET", place: "TOWN", npc: null, scene_id: scene.id, answer_key: scene.steps.map((x, i) => ({ qid: String(i + 1), answer: x.say, word: x.word })) });
    await database.c.life_runs.insertOne(run);
    return { run_id: String(run._id), kind: "STREET", scene: scene.id };
  }
  if (b.kind === "QUIZ") {
    if (!TOPICS[b.place]) throw new AppError("NOT_FOUND", "Không có phòng này");
    const questions = buildQuiz(quizItems(b.place), seed, cfg.life.quiz_questions);
    if (!questions.length) throw new AppError("NO_CONTENT", "Phòng này chưa đủ câu hỏi");
    const run = newRun(userId, today, now, { kind: "QUIZ", place: b.place, npc: null, scene_id: null, answer_key: questions.map((q) => ({ qid: q.qid, answer: q.answer, ...(q.word ? { word: q.word } : {}) })) });
    await database.c.life_runs.insertOne(run);
    return { run_id: String(run._id), kind: "QUIZ", questions };
  }
  const npc = npcById(b.npc);
  // ngoài phố gặp ai cũng được; trong phòng chỉ có người làm ở đó
  if (!npc || (b.place !== "TOWN" && npc.work !== b.place)) throw new AppError("NOT_FOUND", "Không gặp được người này ở đây");
  const recent = await database.c.life_runs.find({ user_id: userId, kind: "TALK" }, { projection: { scene_id: 1 } }).sort({ started_at: -1 }).limit(RECENT_SCENES).toArray();
  const scene = pickScene(scenesFor(WORLD.scenes, b.place, now.getTime()), recent.map((r) => r.scene_id ?? ""));
  if (!scene) throw new AppError("NO_CONTENT", "Chưa có chuyện để nói lúc này");
  const turns = buildTalk(scene, WORLD.scenes, seed);
  const run = newRun(userId, today, now, { kind: "TALK", place: b.place, npc: npc.id, scene_id: scene.id, answer_key: talkAnswers(turns) });
  await database.c.life_runs.insertOne(run);
  return { run_id: String(run._id), kind: "TALK", npc: npc.id, turns: turns.map(({ qid, who, en, vi, options }) => ({ qid, who, en, vi, options })) };
}

const SAY = new Map(COMMANDS.map((c) => [keyOf(c), c.say]));
/** Ra lệnh bằng tiếng Anh: so theo Ý của câu, không so nguyên văn. */
function gradeOrders(key: LifeRunDoc["answer_key"], answers: readonly { qid: string; value: string }[]) {
  const given = new Map<string, string>(); for (const a of answers) if (!given.has(a.qid)) given.set(a.qid, a.value.slice(0, 120));
  const results = key.map((k) => ({ qid: k.qid, correct: gradeOrder(given.get(k.qid) ?? "", k.answer) }));
  return { correct: results.filter((r) => r.correct).length, total: key.length, results };
}

/** Tình huống ngoài phố: đọc lại câu đầu tiên người chơi nói ở mỗi bước. */
function gradeStreet(run: LifeRunDoc, answers: readonly { qid: string; value: string }[]) {
  const scene = streetById(run.scene_id ?? ""), given = new Map<string, string>(); for (const a of answers) if (!given.has(a.qid)) given.set(a.qid, a.value.slice(0, 120));
  const results = run.answer_key.map((k, i) => ({ qid: k.qid, correct: !!scene && streetSay(scene, i, given.get(k.qid) ?? "").kind === "OK" }));
  return { correct: results.filter((r) => r.correct).length, total: results.length, results };
}

/** Chấm lại ở server và trả thưởng — MỘT giao dịch, nộp lại nhận đúng kết quả cũ. */
export async function lifeFinish(database: Database, userId: ObjectId, b: z.infer<typeof LifeFinishBody>, now = new Date()): Promise<LifeResult> {
  if (!ObjectId.isValid(b.run_id)) throw new AppError("NOT_FOUND", "Lượt này không tồn tại");
  const { cfg, today } = await begin(database, userId, now), { c } = database;
  const out = await withTransaction(database, async (s) => {
    const run = await c.life_runs.findOne({ _id: new ObjectId(b.run_id), user_id: userId, kind: { $ne: "ACT" } }, { session: s });
    if (!run) throw new AppError("NOT_FOUND", "Lượt này không tồn tại");
    const d = await load(database, userId, cfg, today, now, s);
    if (run.status === "DONE") return { d, replayed: true, result: run.result as unknown as Omit<LifeResult, "state"> };
    const user = await c.users.findOne({ _id: userId }, { session: s });
    if (!user) throw new AppError("NOT_FOUND", "Không tìm thấy người dùng");
    const kind = run.kind as LifeResult["kind"], graded = kind === "ORDERS" ? gradeOrders(run.answer_key, b.answers) : kind === "STREET" ? gradeStreet(run, b.answers) : gradeChoices(run.answer_key, b.answers), passed = graded.correct * 2 >= graded.total && graded.correct > 0;
    const rewarded = graded.correct > 0 && (await rewardedToday(database, userId, today, s)) < cfg.life.rewarded_runs_per_day;
    const bonus = rewarded && moodOf(d.needs) === "HAPPY" ? cfg.life.happy_bonus_xp : 0;
    const award = await awardProgress(database, s, user, cfg, {
      xp: rewarded ? graded.correct * cfg.life.xp_per_correct + bonus : 0, coinsRaw: rewarded ? graded.correct * cfg.life.coins_per_correct : 0,
      coinType: "EARN_LIFE", coinKey: `LIFERUN:${userId}:${run._id}`, today, ref: { run_id: String(run._id), kind, place: run.place }, now,
    });
    if (kind === "TALK") {
      d.needs = applyEffect(d.needs, { fun: 12 });
      if (passed) { d.today = { ...d.today, talks: d.today.talks + 1 }; if (run.npc) d.friends = { ...d.friends, [run.npc]: (d.friends[run.npc] ?? 0) + 1 }; }
    } else await review(database, s, d, run.answer_key, graded.results, cfg, today);
    if ((kind === "ORDERS" || kind === "STREET") && passed) { d.needs = applyEffect(d.needs, { fun: 12 }); d.today = { ...d.today, acts: add(d.today.acts, [kind]) }; }
    if (TOPICS[run.place]) { const p = roomOf(d, run.place); d.rooms = { ...d.rooms, [run.place]: kind === "QUIZ" ? { ...p, quiz: Math.max(p.quiz, graded.correct) } : { ...p, talks: p.talks + (passed ? 1 : 0) } }; }
    const key = new Map(run.answer_key.map((k) => [k.qid, kind === "ORDERS" ? SAY.get(k.answer)! : k.answer]));
    const result: Omit<LifeResult, "state"> = { ...award, kind, correct: graded.correct, total: graded.total, rewarded, bonus_xp: bonus, results: graded.results.map((r) => ({ ...r, answer: key.get(r.qid)! })) };
    await save(database, d, s);
    const upd = await c.life_runs.updateOne({ _id: run._id, status: "OPEN" }, { $set: { status: "DONE", rewarded, local_date: today, result: result as unknown as Record<string, unknown>, completed_at: now } }, { session: s });
    if (upd.modifiedCount !== 1) throw new AppError("CONFLICT", "Lượt này đã được nộp");
    return { d, replayed: false, result, user, run };
  });
  if (!out.replayed && out.user && out.run) {
    await track(database, "life_finished", out.user, { kind: out.result.kind, place: out.run.place, npc: out.run.npc, correct: out.result.correct, total: out.result.total }, { now, session_id: b.run_id });
    await trackAward(database, out.user, out.result as unknown as Parameters<typeof trackAward>[2], now);
  }
  return { ...out.result, ...(out.replayed ? { replayed: true } : {}), state: await view(database, userId, cfg, out.d, now) };
}

/** Kết quả đề của phòng đi vào lịch ôn: sai thì ôn lại sớm; đúng chỉ lên bậc khi đã tới hạn (làm đi làm lại trong ngày không "cày" được). */
async function review(database: Database, s: ClientSession, d: LifeStateDoc, key: LifeRunDoc["answer_key"], results: { qid: string; correct: boolean }[], cfg: AppConfig, today: string): Promise<void> {
  const ok = new Map(results.map((r) => [r.qid, r.correct])), byId = new Map<string, boolean>();
  for (const k of key) { const id = k.word ? bankIdOf(k.word) : undefined; if (id) byId.set(id, (byId.get(id) ?? true) && !!ok.get(k.qid)); }
  if (!byId.size) return;
  const had = await database.c.user_word_progress.find({ user_id: d.user_id, word_id: { $in: [...byId.keys()] } }, { session: s }).toArray();
  const ops = had.filter((p) => !byId.get(p.word_id) || isDue(p, today)).map((p) => {
    const { _id: _i, user_id: _u, word_id: _w, ...next } = applyReview(p as SrsProgress, byId.get(p.word_id)!, today) as WordProgressDoc;
    return { updateOne: { filter: { user_id: d.user_id, word_id: p.word_id }, update: { $set: { ...next, next_review_at: next.next_review_date } } } };
  });
  if (ops.length) await database.c.user_word_progress.bulkWrite(ops, { session: s });
  await enroll(database, s, d, key.flatMap((k) => (k.word ? [k.word] : [])), cfg, today);
}

/** Nhận thưởng mục tiêu ngày hoặc con dấu của phòng; đủ mọi con dấu thì tặng cúp. Bấm nhiều lần chỉ nhận một lần. */
export async function lifeClaim(database: Database, userId: ObjectId, b: z.infer<typeof LifeClaimBody>, now = new Date()): Promise<ClaimResult> {
  const { cfg, user, today } = await begin(database, userId, now);
  const out = await withTransaction(database, async (s) => {
    const d = await load(database, userId, cfg, today, now, s);
    let coins = 0, gift: ClaimResult["gift"] = null;
    if (b.kind === "DAILY") {
      if (!dayDone(d, cfg)) throw new AppError("VALIDATION", "Chưa xong việc hôm nay");
      if (!d.today.claimed && cfg.life.daily.coins > 0 && (await credit(database, s, { userId, amount: cfg.life.daily.coins, type: "EARN_LIFE", key: `LIFEDAY:${userId}:${today}`, ref: { date: today }, now })).applied) coins = cfg.life.daily.coins;
      d.today = { ...d.today, claimed: true };
    } else {
      const zones = stampZones(cfg);
      if (!zones.some((z) => z.zone_id === b.zone)) throw new AppError("NOT_FOUND", "Không có phòng này");
      const p = roomOf(d, b.zone);
      if (!p.stamped && !roomDone(p, cfg.life.room)) throw new AppError("VALIDATION", "Chưa xong nhiệm vụ của phòng");
      if (!p.stamped && cfg.life.room.coins > 0 && (await credit(database, s, { userId, amount: cfg.life.room.coins, type: "EARN_STAMP", key: `STAMP:${userId}:${b.zone}`, ref: { zone: b.zone }, now })).applied) coins = cfg.life.room.coins;
      const last = !p.stamped;
      d.rooms = { ...d.rooms, [b.zone]: { ...p, stamped: true } };
      if (last && zones.every((z) => d.rooms[z.zone_id]?.stamped)) {
        const g = await grantItem(database, s, { userId, sku: cfg.life.stamp_gift, source: "EVENT", key: `STAMPGIFT:${userId}`, ref: { zones: zones.length }, mode: "GIFT", duplicateRatio: cfg.economy.duplicate_gift_coins_ratio, now });
        gift = { sku: cfg.life.stamp_gift, granted: g.granted };
      }
    }
    await save(database, d, s);
    return { d, coins, gift };
  });
  if (b.kind === "STAMP" && out.coins > 0) await track(database, "room_stamped", user, { zone: b.zone }, { now });
  if (out.gift?.granted) await track(database, "item_gifted", user, { sku: out.gift.sku, source: "EVENT" }, { now });
  return { coins: out.coins, gift: out.gift, state: await view(database, userId, cfg, out.d, now) };
}
