import { z } from "zod";

/** Schema nội dung v3 (TS §3). Mọi nguồn dữ liệu phải có license + attribution. */
export const POS = ["noun", "verb", "adj", "adv", "prep", "conj", "phrase"] as const;

export const SourceSchema = z.object({
  type: z.string().min(1),
  id: z.string().nullable().optional(),
  license: z.string().min(1),
  attribution: z.string().min(1),
});

export const ExampleSchema = z.object({
  id: z.string(),
  en: z.string().min(1),
  vi: z.string().min(1),
  tag: z.enum(["WORK", "LIFE"]).nullable().optional(),
  audio_url: z.string().nullable().optional(),
  source: SourceSchema,
});

export const ImageSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("EMOJI"), emoji: z.string().min(1) }),
  z.object({ kind: z.literal("PHOTO"), url: z.string().url(), source: SourceSchema }),
  z.object({ kind: z.literal("NONE") }),
]);

export const ClozeSchema = z.object({
  example_id: z.string(),
  sentence: z.string(),
  answer: z.string(),
  options: z.object({ kind: z.enum(["VOCAB", "FORM"]), distractors: z.array(z.string()).length(3) }),
  grammar_note: z.string().nullable().optional(),
});

export const ReplySchema = z.object({
  question: z.string(),
  correct: z.string(),
  distractors: z.array(z.string()).min(2),
});

export const WordSchema = z.object({
  word_id: z.string(),
  word: z.string().min(1),
  pos: z.enum(POS),
  phonetic: z.string().nullable().optional(),
  meaning_vi: z.string().min(1),
  audio: z
    .object({ url: z.string().nullable(), tts: z.enum(["FILE", "BROWSER"]), source: SourceSchema.nullable().optional() })
    .default({ url: null, tts: "BROWSER", source: null }),
  image: ImageSchema.default({ kind: "NONE" }),
  examples: z.array(ExampleSchema).min(1),
  drills: z
    .object({ cloze: ClozeSchema.nullable().optional(), reply: ReplySchema.nullable().optional() })
    .default({}),
  word_family: z
    .object({
      noun: z.string().nullable(),
      verb: z.string().nullable(),
      adj: z.string().nullable(),
      adv: z.string().nullable(),
    })
    .nullable()
    .optional(),
  distractor_ids: z.array(z.string()).default([]),
  /** Tùy chọn (US-8.4): clip YouTube đã chọn tay + phụ đề thật */
  video_clip: z
    .object({
      youtube_id: z.string().min(5),
      start_sec: z.number().nonnegative(),
      end_sec: z.number().positive(),
      subtitle_en: z.string(),
      subtitle_vi: z.string().nullable().optional(),
      source: z.string().nullable().optional(),
      health: z.object({ status: z.enum(["UNCHECKED", "OK", "BROKEN"]), checked_at: z.string().nullable().optional(), reason: z.string().nullable().optional() }).default({ status: "UNCHECKED" }),
    })
    .nullable()
    .optional(),
  /** Nguồn của từ + nghĩa Việt (nguồn mở hoặc người biên soạn) */
  source: SourceSchema.nullable().optional(),
  /** Có hình minh họa để dùng cho game Nghe–chọn hình */
  visualizable: z.boolean().optional(),
});
export type Word = z.infer<typeof WordSchema>;

export const LessonSchema = z.object({
  lesson_id: z.string(),
  zone: z.string(),
  difficulty: z.number().int().min(1).max(5),
  title_vi: z.string(),
  title_en: z.string(),
  is_published: z.boolean().default(false),
  curation: z
    .object({ status: z.enum(["DRAFT", "REVIEWED"]), reviewed_by: z.string().nullable().optional(), reviewed_at: z.string().nullable().optional() })
    .default({ status: "DRAFT" }),
  words: z.array(WordSchema).length(15),
});
export type Lesson = z.infer<typeof LessonSchema>;

/** Dữ liệu "word_bank" phẳng, dùng tra từ nhiễu. */
export type BankWord = Pick<Word, "word_id" | "word" | "pos" | "meaning_vi" | "image">;

/** Loại nguồn dev-fixture: không bao giờ được publish ở production. */
export const DEV_FIXTURE_LICENSE = "DEV-FIXTURE";
