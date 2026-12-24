import { applyForm, buildCloze, findTarget, tokenize } from "@lucy/content";
import type { QuizItem, TalkScene } from "@lucy/game-engine";
import type { Word } from "@lucy/schemas";
import raw from "@/content/world.json";
import type { LifeWord } from "@/lib/life";
import type { Database } from "./db";
import { TOPICS } from "./topics";

/** Từ vựng đồ vật/hành động và kịch bản nói chuyện của thế giới sống (dựng bởi scripts/world.ts từ nguồn do người viết). */
interface World { words: (Word & { zone: string })[]; places: Record<string, string[]>; scenes: (TalkScene & { turns: (TalkScene["turns"][number] & { src: string })[] })[] }
export const WORLD = raw as unknown as World;
export const WORLD_LESSON = "WORLD";
const byWord = new Map(WORLD.words.map((w) => [w.word, w]));
export const worldWord = (word: string) => byWord.get(word.toLowerCase());
/** Từ có câu ví dụ đủ chuẩn → vào kho ôn tập và trò chơi. */
export const BANK_WORDS = WORLD.words.filter((w) => w.examples.length > 0);
const bankIds = new Map(BANK_WORDS.map((w) => [w.word, w.word_id]));
export const bankIdOf = (word: string) => bankIds.get(word.toLowerCase());

const loaded = new WeakMap<Database, Promise<void>>();
/** Đưa từ của thế giới vào `word_bank` (một lần mỗi tiến trình, chạy lại an toàn) để bài ôn SRS và trò chơi dùng được. */
export function ensureWorld(database: Database): Promise<void> {
  let p = loaded.get(database);
  if (!p) {
    p = database.c.word_bank.bulkWrite(BANK_WORDS.map(({ zone, ...w }) => ({ updateOne: { filter: { word_id: w.word_id }, update: { $set: { ...w, lesson_id: WORLD_LESSON, zone } }, upsert: true } })), { ordered: false }).then(() => undefined);
    loaded.set(database, p);
    p.catch(() => loaded.delete(database));
  }
  return p;
}

/** Từ gọn cho giao diện. */
export const lifeWords = (): LifeWord[] => WORLD.words.map((w) => ({ word: w.word, pos: w.pos, phonetic: w.phonetic ?? null, meaning_vi: w.meaning_vi, emoji: w.image.kind === "EMOJI" ? w.image.emoji : null, example: w.examples[0] ? { en: w.examples[0].en, vi: w.examples[0].vi } : null }));

/** Từ được tính là "của phòng": từ trong bài đọc của chủ đề + đồ vật trong phòng. */
export const roomVocabulary = (zone: string): Set<string> => new Set([...(TOPICS[zone]?.words.map((w) => w.word.toLowerCase()) ?? []), ...(WORLD.places[zone] ?? [])]);

/** Từ ôn được theo từng vùng. `skip` = từ đã có trong bài học. */
export function worldGroups(zones: readonly string[], skip: ReadonlySet<string>): [zone: string, ids: string[]][] {
  const ids = (words: Iterable<string>) => [...words].filter((w) => !skip.has(w)).map(bankIdOf).filter((x): x is string => !!x);
  return zones.map((z): [string, string[]] => [z, ids(roomVocabulary(z))]).filter(([, l]) => l.length > 0);
}

const BLANK = "_____";
const sentencesOf = (p: string) => p.match(/[^.!?]+[.!?]+(?=\s|$)/g)?.map((s) => s.trim()) ?? [];
const cache = new Map<string, QuizItem[]>();
/**
 * Đề của phòng, dựng bằng luật từ chính nội dung của phòng (không soạn thêm câu chữ):
 *  CLOZE   — câu trong bài đọc bị khuyết một từ của chủ đề; nhiễu cùng loại từ, cùng biến cách, lấy ở phòng khác
 *  READING — đoạn văn bị rút một câu, chọn câu điền lại (kiểu Part 6/7); nhiễu là câu của bài khác
 *  PHOTO   — nhìn ảnh, chọn từ · MEANING — nghĩa tiếng Việt, chọn từ
 */
/** Gần nghĩa nhau: không dùng làm nhiễu của nhau. */
const CLOSE = new Set(["travel", "travels", "fly", "flies"]);
const VERB_SLOT = /\b(who|which|that|can|could|will|would|may|might|must|should|he|she|it|they|we|you|to|not|don't|doesn't)$/i;
/** Mọi dạng từ thật sự xuất hiện trong bài báo và câu ví dụ: nhiễu chia theo quy tắc mà không có thật ("furnitures") thì loại. */
let seen: Set<string> | null = null;
const attested = (): Set<string> => (seen ??= new Set([...Object.values(TOPICS).flatMap((t) => [...t.articles.flatMap((a) => a.text), ...t.words.map((w) => w.word)]), ...WORLD.words.flatMap((w) => [w.word, ...w.examples.map((e) => e.en)])].flatMap((s) => tokenize(s.toLowerCase()).map((x) => x.text))));
export function quizItems(zone: string): QuizItem[] {
  const had = cache.get(zone);
  if (had) return had;
  const topic = TOPICS[zone], out: QuizItem[] = [];
  if (!topic) return out;
  const own = new Set(topic.words.map((w) => w.word.toLowerCase())), foreign = Object.entries(TOPICS).filter(([z]) => z !== zone).flatMap(([, t]) => t.words).filter((w) => !own.has(w.word.toLowerCase()));
  const all = topic.articles.flatMap((a, ai) => a.text.flatMap((p, pi) => sentencesOf(p).map((s, si) => ({ s, ai, pi, si }))));
  for (const { s, ai, pi, si } of all) {
    const n = tokenize(s).length;
    if (n < 6 || n > 22) continue;
    for (const w of topic.words) {
      const pos = w.pos as Word["pos"], hit = findTarget(s, w.word, pos);
      if (!hit) continue;
      // danh từ đứng sau đại từ hay trợ động từ thì thật ra là động từ: bỏ, kẻo nhiễu sai loại từ
      if (pos === "noun" && VERB_SLOT.test(s.slice(0, s.toLowerCase().search(new RegExp(`\\b${w.word.toLowerCase()}`))).trimEnd())) continue;
      const c = buildCloze({ word: w.word, pos, family: { noun: null, verb: null, adj: null, adv: null } } as Parameters<typeof buildCloze>[0], { id: "a", en: s, vi: "", source: { type: "", license: "", attribution: "" } } as Parameters<typeof buildCloze>[1], foreign.map((f) => ({ word: f.word, pos: f.pos as Word["pos"] })));
      if (!c) continue;
      const wrong = [...new Set(foreign.filter((f) => f.pos === w.pos).map((f) => applyForm(f.word, pos, hit.kind)))].filter((x) => attested().has(x) && !(CLOSE.has(x) && CLOSE.has(c.answer.toLowerCase())) && x !== c.answer.toLowerCase() && !s.toLowerCase().includes(x)).map((x) => (/^[A-Z]/.test(c.answer) ? x[0]!.toUpperCase() + x.slice(1) : x));
      out.push({ id: `C${ai}.${pi}.${si}.${w.word}`, kind: "CLOZE", prompt: c.sentence, answer: c.answer, wrong, word: w.word.toLowerCase() });
    }
  }
  const long = (s: string) => { const n = tokenize(s).length; return n >= 5 && n <= 24; };
  topic.articles.forEach((a, ai) => a.text.forEach((p, pi) => {
    const ss = sentencesOf(p);
    if (ss.length < 3) return;
    const others = all.filter((x) => x.ai !== ai && long(x.s)).map((x) => x.s);
    ss.forEach((s, si) => {
      if (si === 0 || !long(s)) return; // giữ câu mở đầu để đoạn văn còn mạch
      const from = Math.max(0, si - 2), part = ss.slice(from, si + 3).map((x, k) => (from + k === si ? BLANK : x)).join(" ");
      out.push({ id: `R${ai}.${pi}.${si}`, kind: "READING", prompt: `${a.title}\n${part}`, answer: s, wrong: others });
    });
  }));
  for (const w of topic.words) if (w.photo) out.push({ id: `P${w.word}`, kind: "PHOTO", prompt: "", image: w.photo.src, note: `${w.photo.credit.by} · ${w.photo.credit.license}`, answer: w.word, wrong: [...topic.words, ...foreign].filter((x) => x.pos === w.pos && x.word !== w.word && x.photo).map((x) => x.word), word: w.word.toLowerCase() });
  const things = [...new Map([...(WORLD.places[zone] ?? []), ...own].map((x) => worldWord(x)).filter((x) => !!x).map((x) => [x.word, x])).values()];
  for (const w of things) out.push({ id: `M${w.word}`, kind: "MEANING", prompt: w.meaning_vi, answer: w.word, wrong: [...things, ...WORLD.words].filter((x) => x.pos === w.pos && x.meaning_vi !== w.meaning_vi && x.word !== w.word).map((x) => x.word), word: w.word });
  cache.set(zone, out);
  return out;
}

/** Nguồn của từ và câu thoại cho trang Nguồn dữ liệu. */
export function worldCredits(): { license: string; attribution: string; count: number }[] {
  const by = new Map<string, { license: string; attribution: string; count: number }>();
  const add = (s: { license: string; attribution: string }) => { const k = `${s.license}|${s.attribution}`, had = by.get(k); if (had) had.count++; else by.set(k, { license: s.license, attribution: s.attribution, count: 1 }); };
  for (const w of WORLD.words) { if (w.source) add(w.source); for (const e of w.examples) add(e.source); }
  for (const s of WORLD.scenes) for (const l of s.turns) add(l.src === "WV" ? { license: "CC BY-SA 4.0", attribution: "Vietnamese phrasebook — Wikivoyage contributors (en.wikivoyage.org)" } : { license: "CC BY 2.0 FR", attribution: "Tatoeba contributors (tatoeba.org)" });
  return [...by.values()];
}
