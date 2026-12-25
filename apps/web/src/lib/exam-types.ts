import type { ExamScore, ExamSection } from "@lucy/game-engine";
import type { ExamTable, ExamTask } from "@lucy/schemas";
import type { Award } from "./api";

export interface ExamLine { s: "W" | "M"; t: string }
export interface ExamSetView { id: string; part: number; photo?: string; script?: ExamLine[]; passage?: string; table?: ExamTable; questions: { qid: string; q: string | null; options: string[] }[] }
export interface ExamStartView { run_id: string; section: ExamSection; minutes: number; seconds_left: number; total: number; sets: ExamSetView[] }
export interface ExamReviewView extends Omit<ExamSetView, "questions"> {
  vi?: string; photo_credit?: string; source: { license: string; attribution: string };
  questions: (ExamSetView["questions"][number] & { answer: number; pick: number | null; note: string; why: string[]; evidence?: string; q_vi?: string; options_vi?: string[] })[];
}
export interface ExamResultView extends Award, ExamScore { section: ExamSection; minutes: number; scaled: number | null; no_reward: "LATE" | "LOW" | "LIMIT" | null; streak: { current: number } | null; review: ExamReviewView[] }
export interface ExamInfoView {
  minutes: number[]; rewarded_left: number; reward_min_percent: number;
  sections: { id: ExamSection; questions: number; done: number; correct: number; total: number }[];
  recent: { section: ExamSection; minutes: number; correct: number; total: number; percent: number; at: string }[];
  tasks: { SPEAKING: number; WRITING: number };
}
export type TaskView = ExamTask;
export type Picks = Record<string, number | null>;
