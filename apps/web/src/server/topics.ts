import type { ObjectId } from "mongodb";
import { grammarNote } from "@lucy/content";
import type { Word } from "@lucy/schemas";
import translations from "@/content/article-vi.json";
import raw from "@/content/topics.json";
import type { Credit, TopicArticle, TopicGrammar, TopicPhoto, TopicWord, ZoneSpace } from "@/lib/zone-space";
import type { Database } from "./db";
import { AppError } from "./errors";
import { buildZones } from "./profile";

/** Nội dung mở của từng chủ đề (bài đọc Simple English Wikipedia, ảnh Wikimedia Commons, nghĩa Wiktionary). Do người viết, giữ nguyên câu gốc, mỗi mẩu có giấy phép + ghi công. */
interface Topic { photos: TopicPhoto[]; articles: TopicArticle[]; words: Omit<TopicWord, "from">[]; grammar: TopicGrammar[] }
export const TOPICS = raw as unknown as Record<string, Topic>;
/** Bản dịch do người dịch (xem server/translate.ts); chưa có thì bài chỉ hiện tiếng Anh. */
const VI = translations as Record<string, { by: string; license: string; text: string[] }>;
const MAX_WORDS = 60, MAX_USES = 4;

const lessonWord = (w: Word): TopicWord => {
  const e = w.examples[0], img = w.image;
  const credit = (s: { attribution: string; license: string } | null | undefined): Credit | null => (s ? { by: s.attribution, license: s.license, url: "" } : null);
  return {
    word: w.word, pos: w.pos, phonetic: w.phonetic ?? null, meaning_vi: w.meaning_vi, from: "LESSON", credit: credit(w.source ?? e?.source), example: e ? { en: e.en, vi: e.vi } : null,
    emoji: img.kind === "EMOJI" ? img.emoji : null, photo: img.kind === "PHOTO" ? { src: img.url, w: 400, h: 300, title: w.word, credit: credit(img.source)! } : null,
  };
};

/** Ghép luật ngữ pháp từ câu điền chỗ trống của bài học (luật tất định trong @lucy/content) với ví dụ lấy từ bài đọc; câu của bài học đứng trước. */
export function groupGrammar(words: readonly Word[], base: readonly TopicGrammar[]): TopicGrammar[] {
  const by = new Map<string, TopicGrammar["uses"]>();
  for (const w of words) {
    const c = w.drills.cloze, at = c?.sentence.indexOf("_____") ?? -1;
    if (!c || at < 0) continue;
    const { note, rule } = grammarNote(c.sentence, w.pos);
    if (rule === "generic") continue;
    by.set(rule, [...(by.get(rule) ?? []), { before: c.sentence.slice(0, at).trim(), target: c.answer, after: c.sentence.slice(at + 5).trim(), note, vi: w.examples.find((e) => e.id === c.example_id)?.vi ?? null }]);
  }
  for (const g of base) by.set(g.rule, [...(by.get(g.rule) ?? []), ...g.uses]);
  return [...by].map(([rule, uses]) => ({ rule, uses: uses.slice(0, MAX_USES) })).sort((a, b) => b.uses.length - a.uses.length);
}

/** Không gian chủ đề của một vùng. Vùng đang khóa vẫn xem được (đọc, từ vựng); chỉ bài học mới cần đủ level. */
export async function zoneSpace(database: Database, userId: ObjectId, zoneId: string): Promise<ZoneSpace> {
  const zone = (await buildZones(database, userId)).zones.find((z) => z.zone_id === zoneId);
  if (!zone) throw new AppError("NOT_FOUND", "Vùng học không tồn tại");
  const lessons = await database.c.lessons.find({ is_published: true, zone: zoneId }, { projection: { words: 1 } }).sort({ lesson_id: 1 }).limit(8).toArray();
  const topic: Topic = TOPICS[zoneId] ?? { photos: [], articles: [], words: [], grammar: [] };
  const own = lessons.flatMap((l) => l.words), seen = new Set<string>(), words: TopicWord[] = [];
  for (const w of [...own.map(lessonWord), ...topic.words.map((x) => ({ ...x, from: "TOPIC" as const }))]) { const k = w.word.toLowerCase(); if (seen.has(k) || words.length >= MAX_WORDS) continue; seen.add(k); words.push(w); }
  return { zone: { zone_id: zone.zone_id, name_vi: zone.name_vi, min_level: zone.min_level, unlocked: zone.unlocked, lesson_count: zone.lesson_count }, photos: topic.photos, articles: topic.articles.map((a) => { const v = VI[a.title]; return v && v.text.length === a.text.length ? { ...a, vi: { text: v.text, by: `${v.by} · ${v.license}` } } : a; }), words, grammar: groupGrammar(own, topic.grammar) };
}

/** Nguồn của nội dung chủ đề cho trang Nguồn dữ liệu công khai. */
export function topicCredits(): (Credit & { kind: "ARTICLE" | "PHOTO" | "WORD"; title: string })[] {
  const out = new Map<string, Credit & { kind: "ARTICLE" | "PHOTO" | "WORD"; title: string }>();
  for (const t of Object.values(TOPICS)) {
    for (const a of t.articles) out.set(a.credit.url, { kind: "ARTICLE", title: a.title, ...a.credit });
    for (const p of [...t.photos, ...t.words.flatMap((w) => (w.photo ? [w.photo] : []))]) out.set(p.credit.url, { kind: "PHOTO", title: p.title, ...p.credit });
    for (const w of t.words) if (w.credit) out.set(w.credit.url, { kind: "WORD", title: w.word, ...w.credit });
  }
  return [...out.values()];
}
