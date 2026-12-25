import { z } from "zod";
import { SourceSchema } from "./content";

/** Kho luyện đề: 7 Part Nghe–Đọc + bài Nói/Viết. Dựng bằng luật từ dữ liệu mở do NGƯỜI viết (packages/content/src/exam). */
export const EXAM_PARTS = [1, 2, 3, 4, 5, 6, 7] as const;
export type ExamPart = (typeof EXAM_PARTS)[number];

export const ExamPhotoSchema = z.object({ file: z.string().min(1), source: SourceSchema });
export const ExamQuestionSchema = z
  .object({
    /** null: Part 1/2 (đề nằm ở ảnh hoặc câu nghe) và Part 6 (chỗ trống trong bài) */
    q: z.string().nullable(),
    options: z.array(z.string().min(1)).min(3).max(4),
    answer: z.number().int().min(0),
    /** giải thích tiếng Việt: vì sao đúng */
    note: z.string().min(1),
    /** lý do từng lựa chọn sai, cùng thứ tự với options (chuỗi rỗng = không có ghi chú riêng) */
    why: z.array(z.string()).optional(),
    /** câu trong bài chứa đáp án */
    evidence: z.string().optional(),
    q_vi: z.string().optional(),
    options_vi: z.array(z.string()).optional(),
  })
  .refine((q) => q.answer < q.options.length && new Set(q.options.map((o) => o.toLowerCase().trim())).size === q.options.length, "Đáp án ngoài phạm vi hoặc lựa chọn bị trùng");

export const ExamTableSchema = z
  .object({ title: z.string().min(1), head: z.array(z.string().min(1)).min(2).max(6), rows: z.array(z.array(z.string().min(1))).min(3).max(8) })
  .refine((t) => t.rows.every((r) => r.length === t.head.length), "Dòng không đủ cột");
export type ExamTable = z.infer<typeof ExamTableSchema>;

export const ExamItemSchema = z.object({
  id: z.string().regex(/^P[1-7]-[\w-]+$/),
  part: z.number().int().min(1).max(7),
  photo: ExamPhotoSchema.optional(),
  /** lời thoại (Part 2–4); s = người nói */
  script: z.array(z.object({ s: z.enum(["W", "M"]), t: z.string().min(1) })).optional(),
  /** bài đọc (Part 6–7); chỗ trống viết là [1], [2]… */
  passage: z.string().optional(),
  /** bảng biểu (Part 7): lịch tàu xe, bảng giá… Cột đầu là tên dòng. */
  table: ExamTableSchema.optional(),
  /** bản dịch do người dịch */
  vi: z.string().optional(),
  questions: z.array(ExamQuestionSchema).min(1).max(5),
  source: SourceSchema,
});
export type ExamItem = z.infer<typeof ExamItemSchema>;
export type ExamQuestion = ExamItem["questions"][number];

export const EXAM_TASK_KINDS = ["READ_ALOUD", "PHOTO_TALK", "ANSWER", "INFO", "OPINION", "PHOTO_SENTENCE", "EMAIL", "ESSAY"] as const;
export type ExamTaskKind = (typeof EXAM_TASK_KINDS)[number];
export const ExamTaskSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(EXAM_TASK_KINDS),
  /** đề bài tiếng Anh (đoạn cần đọc, câu hỏi, ý kiến…) */
  prompt: z.string(),
  prompt_vi: z.string().optional(),
  photo: ExamPhotoSchema.optional(),
  /** hai từ bắt buộc (viết câu theo ảnh) */
  words: z.array(z.string()).optional(),
  /** bảng thông tin (nói theo thông tin / viết email) */
  facts: z.array(z.object({ label: z.string(), value: z.string() })).optional(),
  /** các câu hỏi con + câu trả lời của người thật */
  asks: z.array(z.object({ q: z.string(), a: z.string() })).optional(),
  /** câu/bài mẫu do người viết */
  samples: z.array(z.string()).default([]),
  source: SourceSchema,
});
export type ExamTask = z.infer<typeof ExamTaskSchema>;
export const ExamBankSchema = z.object({ items: z.array(ExamItemSchema), tasks: z.array(ExamTaskSchema) });
export type ExamBank = z.infer<typeof ExamBankSchema>;
