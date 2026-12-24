import { mulberry32, shuffle, weightedPick, type Rng } from "./prng";

/**
 * Thế giới sống: đồng hồ, thời tiết, nhu cầu của Lucy, lịch của cư dân, đề nói chuyện và đề của phòng.
 * Mọi thứ là hàm thuần của (thời gian, seed): mọi máy thấy cùng một bầu trời và server chấm lại được.
 */

/* ---------- đồng hồ & thời tiết ---------- */

/** Một ngày trong game = 24 phút thật (1 phút = 1 giờ game) nên phiên chơi ngắn vẫn thấy ngày và đêm. */
export const GAME_DAY_MS = 24 * 60_000;
export type DayPart = "MORNING" | "DAY" | "EVENING" | "NIGHT";
export interface GameClock { day: number; /** 0–24, có phần lẻ */ hour: number; part: DayPart }
export function gameClock(now: number): GameClock {
  const day = Math.floor(now / GAME_DAY_MS), hour = ((now - day * GAME_DAY_MS) / GAME_DAY_MS) * 24;
  return { day, hour, part: hour < 5 || hour >= 20 ? "NIGHT" : hour < 10 ? "MORNING" : hour < 17 ? "DAY" : "EVENING" };
}
export const clockText = (hour: number): string => { const m = Math.floor(hour * 60 / 10) * 10; return `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };

export const WEATHERS = ["SUNNY", "CLOUDY", "RAINY", "WINDY"] as const;
export type Weather = (typeof WEATHERS)[number];
const WEATHER_WEIGHT: Record<Weather, number> = { SUNNY: 45, CLOUDY: 20, RAINY: 22, WINDY: 13 };
/** Thời tiết đổi mỗi 6 giờ game. */
export const WEATHER_MS = GAME_DAY_MS / 4;
export function weatherAt(now: number): Weather {
  const rng = mulberry32((Math.floor(now / WEATHER_MS) * 2654435761) >>> 0);
  rng();
  return weightedPick(WEATHERS.map((item) => ({ item, weight: WEATHER_WEIGHT[item] })), rng)!;
}

/* ---------- nhu cầu ---------- */

export const NEEDS = ["energy", "food", "hygiene", "fun"] as const;
export type Need = (typeof NEEDS)[number];
export type Needs = Record<Need, number>;
export const FULL_NEEDS: Needs = { energy: 80, food: 70, hygiene: 80, fun: 70 };
/** Lucy không bao giờ kiệt sức hẳn: bỏ chơi vài ngày quay lại vẫn vui. */
export const NEED_FLOOR = 15;
const clamp = (n: number) => Math.max(0, Math.min(100, n));

/** Nhu cầu giảm theo thời gian thật; không giảm dưới sàn. */
export function needsAfter(n: Needs, elapsedMs: number, perHour: number): Needs {
  const drop = (Math.max(0, elapsedMs) / 3_600_000) * perHour;
  return Object.fromEntries(NEEDS.map((k) => [k, n[k] <= NEED_FLOOR ? n[k] : Math.max(NEED_FLOOR, n[k] - drop)])) as Needs;
}
export const applyEffect = (n: Needs, e: Partial<Needs>): Needs => Object.fromEntries(NEEDS.map((k) => [k, clamp(n[k] + (e[k] ?? 0))])) as Needs;
export const moodOf = (n: Needs): "HAPPY" | "OK" | "TIRED" => { const avg = NEEDS.reduce((s, k) => s + n[k], 0) / NEEDS.length, low = Math.min(...NEEDS.map((k) => n[k])); return low < 30 ? "TIRED" : avg >= 65 ? "HAPPY" : "OK"; };
/** Nhu cầu cần chăm nhất lúc này (để gợi ý việc nên làm). */
export const lowestNeed = (n: Needs): Need => [...NEEDS].sort((a, b) => n[a] - n[b])[0]!;

/** Việc hằng ngày. `words`: động từ trước, rồi đồ vật; `price` = khóa giá trong app_config.life.prices (không có = miễn phí). */
export interface LifeAct { id: string; place: string; words: string[]; effect: Partial<Needs>; price?: "meal" | "drink" }
export const LIFE_ACTS: readonly LifeAct[] = [
  { id: "SLEEP", place: "HOME", words: ["sleep", "bed", "pillow"], effect: { energy: 70 } },
  { id: "WASH", place: "HOME", words: ["wash", "bath", "soap"], effect: { hygiene: 70 } },
  { id: "BRUSH", place: "HOME", words: ["clean", "toothbrush"], effect: { hygiene: 25 } },
  { id: "COOK", place: "HOME", words: ["cook", "pan", "egg"], effect: { food: 40, energy: -5 } },
  { id: "DRINK", place: "HOME", words: ["drink", "cup", "tea"], effect: { food: 10, energy: 8 } },
  { id: "READ", place: "HOME", words: ["read", "book"], effect: { fun: 20 } },
  { id: "STUDY", place: "HOME", words: ["study", "desk"], effect: { fun: 5, energy: -8 } },
  { id: "PLAY", place: "HOME", words: ["play", "guitar"], effect: { fun: 35, energy: -5 } },
  { id: "LISTEN", place: "HOME", words: ["listen", "radio"], effect: { fun: 20 } },
  { id: "SWEEP", place: "HOME", words: ["sweep", "broom"], effect: { hygiene: 15, energy: -5 } },
  { id: "REST", place: "HOME", words: ["rest", "sofa"], effect: { energy: 20, fun: 5 } },
  { id: "SIT", place: "TOWN", words: ["sit", "bench"], effect: { energy: 12 } },
  { id: "DANCE", place: "TOWN", words: ["dance"], effect: { fun: 25, energy: -8 } },
  { id: "SING", place: "TOWN", words: ["sing"], effect: { fun: 20 } },
  { id: "EAT_SOUP", place: "RESTAURANT", words: ["eat", "soup"], effect: { food: 60 }, price: "meal" },
  { id: "EAT_FISH", place: "RESTAURANT", words: ["eat", "fish", "rice"], effect: { food: 80 }, price: "meal" },
  { id: "EAT_CAKE", place: "RESTAURANT", words: ["eat", "cake"], effect: { food: 35, fun: 20 }, price: "meal" },
  { id: "DRINK_COFFEE", place: "RESTAURANT", words: ["drink", "coffee"], effect: { energy: 30 }, price: "drink" },
  { id: "WORK", place: "OFFICE", words: ["work", "computer"], effect: { fun: 5, energy: -12 } },
  { id: "CARRY", place: "LOGISTICS", words: ["carry", "box"], effect: { fun: 5, energy: -12 } },
  { id: "WAIT", place: "AIRPORT", words: ["wait", "seat"], effect: { energy: 10 } },
  { id: "NAP", place: "HOTEL", words: ["sleep", "bed"], effect: { energy: 40 } },
  { id: "WEAR", place: "SHOPPING", words: ["wear", "shirt"], effect: { fun: 20 } },
  { id: "CHECKUP", place: "HEALTH", words: ["rest", "doctor"], effect: { energy: 15, hygiene: 10 } },
  { id: "WRITE", place: "INTERVIEW", words: ["write", "pen", "paper"], effect: { fun: 5, energy: -5 } },
  { id: "LEARN", place: "TOEIC", words: ["read", "book"], effect: { fun: 15 } },
];
export const actById = (id: string): LifeAct | undefined => LIFE_ACTS.find((a) => a.id === id);

/* ---------- cư dân ---------- */

export interface Npc { id: string; name: string; species: "rabbit" | "fox" | "bear" | "cat" | "panda" | "frog" | "dog" | "koala" | "owl"; color: string; /** nơi làm việc (có mặt trong phòng) */ work: string; /** lệch lịch, giờ game */ shift: number }
export const NPCS: readonly Npc[] = [
  { id: "MIA", name: "Mia", species: "rabbit", color: "#ffc6de", work: "HOTEL", shift: 0 },
  { id: "ZOE", name: "Zoe", species: "fox", color: "#ff9a4d", work: "AIRPORT", shift: 3 },
  { id: "LEO", name: "Leo", species: "cat", color: "#ffcf5c", work: "RESTAURANT", shift: 6 },
  { id: "NORA", name: "Nora", species: "cat", color: "#b9a4ff", work: "SHOPPING", shift: 9 },
  { id: "PAM", name: "Pam", species: "panda", color: "#ffffff", work: "HEALTH", shift: 12 },
  { id: "FINN", name: "Finn", species: "frog", color: "#7fd66b", work: "INTERVIEW", shift: 15 },
  { id: "MAX", name: "Max", species: "dog", color: "#d9a06a", work: "OFFICE", shift: 18 },
  { id: "BEN", name: "Ben", species: "bear", color: "#a9754a", work: "LOGISTICS", shift: 21 },
  { id: "KIKI", name: "Kiki", species: "koala", color: "#a9b6cc", work: "TOEIC", shift: 5 },
  { id: "MOM", name: "Mom", species: "owl", color: "#ff9fb5", work: "HOME", shift: 14 },
];
export const npcById = (id: string): Npc | undefined => NPCS.find((n) => n.id === id);
/** Một ngày của cư dân: ngủ, đi dạo, đi làm, ăn trưa, làm tiếp, đi chơi. Ca lệch nhau nên lúc nào phố cũng có người. */
const ROUTINE: readonly [from: number, place: "HOME" | "PLAZA" | "WORK" | "LUNCH" | "FUN"][] = [[0, "HOME"], [6, "PLAZA"], [9, "WORK"], [12, "LUNCH"], [13.5, "PLAZA"], [15, "WORK"], [18, "PLAZA"], [21, "FUN"], [23, "PLAZA"]];
export interface NpcSlot { place: string; /** mốc thời gian thật lúc bắt đầu chặng này */ since: number; from: string; /** mốc hết chặng */ until: number }
export function npcSlot(npc: Npc, now: number): NpcSlot {
  const where = (k: number) => { const p = ROUTINE[(k + ROUTINE.length) % ROUTINE.length]![1]; return p === "PLAZA" ? "PLAZA" : p === "WORK" ? npc.work : p === "LUNCH" ? "RESTAURANT" : p === "FUN" ? "@ARCADE" : "@HOUSE"; };
  const hourMs = GAME_DAY_MS / 24, shifted = now + npc.shift * hourMs, { day, hour } = gameClock(shifted);
  let i = ROUTINE.length - 1;
  while (i > 0 && ROUTINE[i]![0] > hour) i--;
  const start = day * GAME_DAY_MS + ROUTINE[i]![0] * hourMs - npc.shift * hourMs, end = day * GAME_DAY_MS + (ROUTINE[i + 1]?.[0] ?? 24) * hourMs - npc.shift * hourMs;
  return { place: where(i), from: where(i - 1), since: start, until: end };
}

/* ---------- nói chuyện ---------- */

export interface TalkLine { who: "npc" | "you"; en: string; vi: string }
export interface TalkScene { id: string; place: string; npc: string; when: readonly string[]; turns: readonly TalkLine[] }
export interface TalkTurn { qid: string; who: "npc" | "you"; en: string; vi: string; /** chỉ có ở lượt của người chơi: các câu để chọn */ options: string[] }

/** Cảnh nói chuyện hợp lúc này: đúng nơi, đúng thời tiết/buổi; cảnh gắn với thời tiết hoặc buổi được ưu tiên. */
export function scenesFor(scenes: readonly TalkScene[], place: string, now: number): TalkScene[] {
  const tags = new Set<string>([weatherAt(now), gameClock(now).part]);
  return scenes.filter((s) => s.place === place && (!s.when.length || s.when.some((w) => tags.has(w)))).sort((a, b) => b.when.length - a.when.length || a.id.localeCompare(b.id));
}
/** Chọn cảnh ít gặp gần đây nhất; `recent` xếp mới nhất trước. */
export function pickScene(scenes: readonly TalkScene[], recent: readonly string[]): TalkScene | null {
  const age = (s: TalkScene) => { const i = recent.indexOf(s.id); return i < 0 ? Infinity : i; };
  return [...scenes].sort((a, b) => (age(a) === age(b) ? 0 : age(a) < age(b) ? 1 : -1))[0] ?? null;
}

const tokens = (s: string) => new Set(s.toLowerCase().replace(/[’‘]/g, "'").match(/[a-z']+/g) ?? []);
/** Hai câu quá giống nhau thì không dùng làm nhiễu của nhau (đáp án phải duy nhất). */
export function similar(a: string, b: string): boolean {
  const x = tokens(a), y = tokens(b), both = [...x].filter((t) => y.has(t)).length;
  return both / Math.max(1, Math.min(x.size, y.size)) >= 0.6;
}
/** Mỗi lượt của người chơi: thấy ý cần nói bằng tiếng Việt, chọn đúng câu tiếng Anh trong `n` câu. Nhiễu lấy từ câu của các cảnh khác. */
export function buildTalk(scene: TalkScene, all: readonly TalkScene[], seed: number, n = 3): TalkTurn[] {
  const rng = mulberry32(seed), mine = all.filter((s) => s.id !== scene.id), said = (s: TalkScene) => s.turns.filter((t) => t.who === "you");
  const pool = [...mine.filter((s) => s.place === scene.place), ...mine.filter((s) => s.place !== scene.place)].flatMap(said);
  return scene.turns.map((t, i) => {
    if (t.who === "npc") return { qid: `${i}`, ...t, options: [] };
    const wrong: string[] = [];
    // nửa đầu ưu tiên cùng nơi chốn (khó hơn), vẫn xáo để mỗi lượt một khác
    for (const c of [...shuffle(pool.slice(0, 12), rng), ...shuffle(pool, rng)]) {
      if (wrong.length >= n - 1) break;
      if (c.vi === t.vi || similar(c.en, t.en) || wrong.some((w) => similar(w, c.en))) continue;
      wrong.push(c.en);
    }
    return { qid: `${i}`, ...t, options: shuffle([t.en, ...wrong], rng) };
  });
}

/* ---------- câu hỏi trong phòng ---------- */

export const QUIZ_KINDS = ["CLOZE", "PHOTO", "READING", "MEANING"] as const;
export type QuizKind = (typeof QUIZ_KINDS)[number];
export interface QuizItem { id: string; kind: QuizKind; /** câu hỏi: câu khuyết, đoạn văn, hoặc nghĩa tiếng Việt */ prompt: string; image?: string; note?: string; answer: string; wrong: string[]; /** từ liên quan để ghi nhận khi trả lời */ word?: string }
export interface QuizQuestion { qid: string; kind: QuizKind; prompt: string; image?: string; note?: string; options: string[]; answer: string; word?: string }
/** Đề của phòng: xoay vòng các dạng để lượt nào cũng có đủ điền từ, nhìn ảnh, đọc hiểu, nghĩa của từ. */
export function buildQuiz(items: readonly QuizItem[], seed: number, count: number, n = 4): QuizQuestion[] {
  const rng: Rng = mulberry32(seed), by = QUIZ_KINDS.map((k) => shuffle(items.filter((i) => i.kind === k && new Set(i.wrong).size >= n - 1), rng)), out: QuizQuestion[] = [], used = new Set<string>();
  for (let r = 0; out.length < count && by.some((b) => r < b.length); r++) for (const b of by) {
    const it = b[r];
    if (!it || out.length >= count || used.has(it.answer)) continue;
    used.add(it.answer);
    out.push({ qid: it.id, kind: it.kind, prompt: it.prompt, ...(it.image ? { image: it.image } : {}), ...(it.note ? { note: it.note } : {}), ...(it.word ? { word: it.word } : {}), answer: it.answer, options: shuffle([it.answer, ...shuffle([...new Set(it.wrong)], rng).slice(0, n - 1)], rng) });
  }
  return out;
}

export interface Checked { correct: number; total: number; results: { qid: string; correct: boolean }[] }
/** Chấm chung cho nói chuyện và đề phòng: thiếu câu = sai, trùng qid chỉ tính lần đầu. */
export function gradeChoices(questions: readonly { qid: string; answer: string }[], answers: readonly { qid: string; value: string }[]): Checked {
  const given = new Map<string, string>();
  for (const a of answers) if (!given.has(a.qid)) given.set(a.qid, a.value);
  const results = questions.map((q) => ({ qid: q.qid, correct: given.get(q.qid) === q.answer }));
  return { correct: results.filter((r) => r.correct).length, total: questions.length, results };
}
export const talkAnswers = (turns: readonly TalkTurn[]) => turns.filter((t) => t.who === "you").map((t) => ({ qid: t.qid, answer: t.en }));

/* ---------- nhiệm vụ của phòng ---------- */

export interface RoomProgress { read: string[]; heard: string[]; /** số câu đúng cao nhất trong một lượt đề */ quiz: number; talks: number; stamped: boolean }
export const EMPTY_ROOM: RoomProgress = { read: [], heard: [], quiz: 0, talks: 0, stamped: false };
export interface RoomGoals { read: number; hear: number; quiz: number; talk: number }
export interface RoomTask { id: keyof RoomGoals; done: number; goal: number }
export const roomTasks = (p: RoomProgress, g: RoomGoals): RoomTask[] => [
  { id: "read", done: Math.min(p.read.length, g.read), goal: g.read }, { id: "hear", done: Math.min(p.heard.length, g.hear), goal: g.hear },
  { id: "talk", done: Math.min(p.talks, g.talk), goal: g.talk }, { id: "quiz", done: Math.min(p.quiz, g.quiz), goal: g.quiz },
];
export const roomDone = (p: RoomProgress, g: RoomGoals): boolean => roomTasks(p, g).every((t) => t.done >= t.goal);
