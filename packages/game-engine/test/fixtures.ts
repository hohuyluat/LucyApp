import { buildDevFixtureLessons, type BankWord, type Lesson, type Word } from "@lucy/schemas";

export const lessons = buildDevFixtureLessons().map((l) => ({ ...l, is_published: true }));
export const lesson: Lesson = lessons[0]!;
export const bank = new Map<string, BankWord>(
  lessons.flatMap((l) => l.words).map((w) => [w.word_id, { word_id: w.word_id, word: w.word, pos: w.pos, meaning_vi: w.meaning_vi, image: w.image }]),
);
export const reviewWords: Word[] = lessons[1]!.words.slice(0, 6);
