import type { Needs, QuizQuestion, RoomTask, TalkTurn } from "@lucy/game-engine";
import type { Award } from "./api";

/** Kiểu dữ liệu của thế giới sống, dùng chung cho server và giao diện. */
export interface LifeWord { word: string; pos: string; phonetic: string | null; meaning_vi: string; emoji: string | null; example: { en: string; vi: string } | null }
export interface LifeWorld { words: LifeWord[]; places: Record<string, string[]> }
export interface LifeToday { talk: number; words: number; act: number; goals: { talk: number; words: number; act: number }; coins: number; done: boolean; claimed: boolean }
export interface LifeRoom { zone: string; name_vi: string; stamped: boolean; ready: boolean; tasks: RoomTask[] }
export interface LifeState {
  /** giờ server (ms) để mọi máy thấy cùng một bầu trời dù đồng hồ máy sai */
  now: number;
  needs: Needs;
  mood: "HAPPY" | "OK" | "TIRED";
  today: LifeToday;
  rooms: LifeRoom[];
  stamp_coins: number;
  friends: Record<string, number>;
  prices: { meal: number; drink: number };
  rewarded_left: number;
  /** đồ đang bày trong nhà */
  decor: string[];
}
export interface TalkStart { run_id: string; kind: "TALK"; npc: string; turns: TalkTurn[] }
export interface QuizStart { run_id: string; kind: "QUIZ"; questions: QuizQuestion[] }
/** Thử thách: ra đúng lệnh tiếng Anh cho từng việc. `id`/`x` là việc cần làm; câu đúng tra ở game-engine. */
export interface OrdersStart { run_id: string; kind: "ORDERS"; orders: { qid: string; id: string; x: string | null }[] }
/** Tình huống ngoài phố: nội dung tra ở game-engine theo `scene`; câu trả lời của bước thứ i có qid là i + 1. */
export interface StreetStart { run_id: string; kind: "STREET"; scene: string }
export interface LifeResult extends Award { kind: "TALK" | "QUIZ" | "ORDERS" | "STREET"; correct: number; total: number; rewarded: boolean; bonus_xp: number; results: { qid: string; correct: boolean; answer: string }[]; state: LifeState; replayed?: boolean }
export interface ClaimResult { coins: number; gift: { sku: string; granted: number } | null; state: LifeState }
