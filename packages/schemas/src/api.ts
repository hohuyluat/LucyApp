import { z } from "zod";

export const ERROR_CODES = {
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  VALIDATION: 422,
  RATE_LIMITED: 429,
  INSUFFICIENT_FUNDS: 409,
  LEVEL_TOO_LOW: 409,
  ALREADY_OWNED: 409,
  INVENTORY_FULL: 409,
  NO_CONTENT: 409,
  FEATURE_DISABLED: 403,
  CONFLICT: 409,
  /** Máy chủ chạy nhưng chưa nối được cơ sở dữ liệu */
  UNAVAILABLE: 503,
} as const;
export type ErrorCode = keyof typeof ERROR_CODES;

export const RegisterBody = z.object({
  email: z.string().email().max(200),
  password: z.string().min(8).max(200),
  display_name: z.string().trim().min(2).max(20),
  accept_terms: z.literal(true),
  toeic_target: z.union([z.literal(500), z.literal(750), z.literal(850)]).optional(),
  invite_code: z.string().max(40).optional(),
  turnstile_token: z.string().max(2048).optional(),
});
export const ForgotBody = z.object({ email: z.string().email().max(200), turnstile_token: z.string().max(2048).optional() });
export const ResetBody = z.object({ token: z.string().min(20).max(200), password: z.string().min(8).max(200) });
export const DeleteAccountBody = z.object({ password: z.string().min(1).max(200) });
export const ConsentBody = z.object({ terms_version: z.string().min(1).max(20) });
export const ContentReportBody = z.object({
  word_id: z.string().min(1).max(40),
  kind: z.enum(["WRONG_MEANING", "WRONG_AUDIO", "BAD_VIDEO", "TYPO", "OTHER"]),
  note: z.string().trim().max(200).optional(),
});
export const FeedbackBody = z.object({
  score: z.number().int().min(1).max(5),
  comment: z.string().trim().max(500).optional(),
  lesson_id: z.string().max(20).optional(),
  milestone: z.union([z.literal(3), z.literal(10)]),
});
export const LoginBody = z.object({ email: z.string().email(), password: z.string().min(1) });

export const StartLessonBody = z.object({ zone: z.string().optional() });

export const SubmitStageBody = z.object({
  session_id: z.string().min(1),
  stage_idx: z.number().int().min(0).max(2),
  attempt_id: z.string().min(1).max(100),
  answers: z.array(z.object({ qid: z.string(), value: z.string().max(500), ms: z.number().int().min(0).max(600000).optional() })).max(50),
});
export const ClaimChestBody = z.object({ session_id: z.string().min(1) });

export const PurchaseBody = z.object({
  sku: z.string().min(1),
  qty: z.number().int().min(1).max(10).default(1),
  idempotency_key: z.string().min(8).max(100),
});
export const EquipBody = z.object({ sku: z.string().min(1) });

/** Gói câu hỏi: EASY = bài độ khó 1–2, MEDIUM = 3, HARD = 4–5, MIX = theo level như bài học. */
export const ARCADE_PACKS = ["EASY", "MEDIUM", "HARD", "MIX"] as const;
export const ArcadeStartBody = z.object({
  game: z.enum(["MONSTER", "RUNNER", "DELIVERY", "BEANSTALK"]),
  difficulty: z.enum(ARCADE_PACKS).default("MIX"),
  /** "ALL" hoặc mã vùng (chủ đề) đã mở khóa */
  zone: z.string().min(1).max(40).default("ALL"),
});
export const ArcadeFinishBody = z.object({
  run_id: z.string().min(1).max(40),
  answers: z.array(z.object({ rid: z.string().max(60), value: z.string().max(100), ms: z.number().int().min(0).max(600_000).optional(), hope: z.boolean().optional() })).max(50),
});

export const ReviewFinishBody = z.object({
  run_id: z.string().min(1).max(40),
  answers: z.array(z.object({ qid: z.string().max(80), value: z.string().max(500), ms: z.number().int().min(0).max(600_000).optional() })).max(50),
});

/** Luyện đề: `pick` = vị trí lựa chọn (0–3) hoặc null khi bỏ trống */
export const ExamStartBody = z.object({ section: z.enum(["P1", "P2", "P3", "P4", "P5", "P6", "P7", "LISTENING", "READING"]), minutes: z.number().int().min(1).max(240) });
export const ExamFinishBody = z.object({ run_id: z.string().min(1).max(40), answers: z.array(z.object({ qid: z.string().max(80), pick: z.number().int().min(0).max(3).nullable() })).max(200) });

/** Thế giới sống: chạm/nghe từ, đọc bài, làm việc hằng ngày, nói chuyện và đề của phòng */
export const LifeTouchBody = z.object({ place: z.string().min(1).max(40), words: z.array(z.string().min(1).max(60)).max(10).default([]), article: z.string().min(1).max(120).optional() });
export const LifeActBody = z.object({ act: z.string().min(1).max(40), key: z.string().min(8).max(100) });
/** Câu lệnh tiếng Anh cho Lucy; server tự hiểu lại câu, không tin máy khách nói đã làm gì */
export const LifeCommandBody = z.object({ text: z.string().min(1).max(120), key: z.string().min(8).max(100) });
export const LifeStartBody = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("ORDERS") }),
  z.object({ kind: z.literal("STREET"), scene: z.string().min(1).max(20).optional() }),
  z.object({ kind: z.literal("TALK"), npc: z.string().min(1).max(20), place: z.string().min(1).max(40) }),
  z.object({ kind: z.literal("QUIZ"), place: z.string().min(1).max(40) }),
]);
export const LifeFinishBody = z.object({ run_id: z.string().min(1).max(40), answers: z.array(z.object({ qid: z.string().max(80), value: z.string().max(500) })).max(20) });
export const LifeClaimBody = z.discriminatedUnion("kind", [z.object({ kind: z.literal("DAILY") }), z.object({ kind: z.literal("STAMP"), zone: z.string().min(1).max(40) })]);
