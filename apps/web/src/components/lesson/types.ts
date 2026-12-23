import type { Word } from "@lucy/schemas";
import type { Award } from "@/lib/api";

export interface StartData {
  session_id: string; resumed: boolean; seed: number; next_stage: number | null; status: string;
  lesson: { lesson_id: string; zone: string; title_vi: string; title_en: string; words: Word[] };
  review_words: Word[];
  bank: { word_id: string; word: string; pos: Word["pos"]; meaning_vi: string; image: Word["image"] }[];
  stages: { idx: number; correct: number; total: number }[];
}
export interface AnswerIn { qid: string; value: string; ms: number }
export interface StageRes extends Award {
  correct: number; total: number; lesson_completed: boolean; accuracy?: number; stars?: number; stage_idx?: number;
  streak?: { current: number; broke?: boolean; shields_used?: number; milestones: { milestone: number; coins: number }[] };
}
export interface ChestRes extends Award { accuracy: number; chest?: { id: string; name_vi: string; mult: number } }
