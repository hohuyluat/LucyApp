import { z } from "zod";
import { ObjectId } from "mongodb";
import { localDate } from "@lucy/game-engine";
import type { Database, UserDoc } from "./db";
import { AppError } from "./errors";

/** TS §9 — danh mục sự kiện. Sự kiện về điểm/tiền do SERVER ghi; client chỉ gửi sự kiện hành vi UI. */
export const SERVER_EVENTS = [
  "signup_completed", "onboarding_completed", "lesson_started", "stage_completed", "lesson_completed", "chest_opened", "level_up",
  "coin_cap_reached", "purchase_completed", "item_equipped", "item_gifted", "streak_broken", "shield_used", "content_reported", "arcade_finished", "daily_goal_reached", "life_finished", "room_stamped", "review_finished", "exam_finished",
] as const;
export const CLIENT_EVENTS = ["word_card_viewed", "video_fallback_shown", "quiz_answered", "minigame_answered", "shop_viewed"] as const;
export const ALL_EVENTS = [...SERVER_EVENTS, ...CLIENT_EVENTS] as const;
export type EventName = (typeof ALL_EVENTS)[number];

/** Sự kiện bắt buộc về tiền/thưởng: vẫn ghi khi người dùng từ chối đo lường. */
export const MANDATORY_EVENTS = new Set<EventName>(["stage_completed", "lesson_completed", "chest_opened", "level_up", "coin_cap_reached", "purchase_completed", "item_gifted", "arcade_finished", "daily_goal_reached", "life_finished", "room_stamped", "review_finished", "exam_finished"]);

const ALLOWED_PROPS: Record<EventName, string[]> = {
  signup_completed: ["method"], onboarding_completed: [], lesson_started: ["lesson_id", "zone", "resumed"],
  word_card_viewed: ["word_id", "media", "has_clip"], video_fallback_shown: ["word_id", "reason"],
  quiz_answered: ["word_id", "type", "correct", "ms"], minigame_answered: ["word_id", "type", "correct", "ms"],
  stage_completed: ["lesson_id", "stage", "correct", "total", "coins_capped"], lesson_completed: ["lesson_id", "stars", "accuracy"],
  chest_opened: ["lesson_id"], level_up: ["from", "to", "gifts"], coin_cap_reached: [], shop_viewed: [], purchase_completed: ["sku", "price"],
  item_equipped: ["sku"], item_gifted: ["sku", "source"], streak_broken: [], shield_used: ["count"], content_reported: ["kind"], arcade_finished: ["game", "correct", "played"], daily_goal_reached: ["goal_xp"], life_finished: ["kind", "place", "npc", "correct", "total"], room_stamped: ["zone"], review_finished: ["correct", "total", "due_left"], exam_finished: ["section", "minutes", "correct", "total"],
};

const Prim = z.union([z.string().max(100), z.number(), z.boolean(), z.null()]);
export const ClientEventSchema = z.object({
  name: z.enum(CLIENT_EVENTS),
  props: z.record(z.string(), Prim).default({}),
  ts: z.number().int().optional(),
  session_id: z.string().max(60).optional(),
});
export const EventsBody = z.object({ events: z.array(z.unknown()).min(1).max(20) });

const clean = (name: EventName, props: Record<string, unknown>) => {
  const out: Record<string, unknown> = {};
  for (const k of ALLOWED_PROPS[name]) if (props[k] !== undefined) out[k] = props[k];
  return out; // thuộc tính ngoài danh sách (có thể là PII) bị bỏ
};

type UserLite = Pick<UserDoc, "_id" | "settings">;

/** Ghi sự kiện từ server. Lỗi ghi sự kiện KHÔNG làm hỏng luồng chính. */
export async function track(db: Database, name: EventName, user: UserLite, props: Record<string, unknown> = {}, o: { session_id?: string; now?: Date } = {}): Promise<void> {
  try {
    if (user.settings?.analytics_opt_out && !MANDATORY_EVENTS.has(name)) return;
    const ts = o.now ?? new Date();
    await db.c.analytics_events.insertOne({ name, user_id: user._id, session_id: o.session_id ?? null, ts, local_date: localDate(ts, user.settings?.timezone ?? "Asia/Ho_Chi_Minh"), props: clean(name, props) });
  } catch (e) {
    console.error(JSON.stringify({ level: "warn", msg: "track_failed", name, err: (e as Error).message }));
  }
}

/** POST /api/events: chỉ nhận sự kiện client hợp lệ; sự kiện lạ/của server bị từ chối cả lô nếu toàn bộ không hợp lệ. */
export async function ingestClientEvents(db: Database, user: UserLite & { settings: UserDoc["settings"] }, raw: unknown[], now = new Date()): Promise<{ accepted: number; rejected: number }> {
  const docs: Record<string, unknown>[] = [];
  let rejected = 0;
  for (const r of raw) {
    const p = ClientEventSchema.safeParse(r);
    if (!p.success) { rejected++; continue; }
    if (user.settings?.analytics_opt_out) { rejected++; continue; }
    const ts = p.data.ts && Math.abs(p.data.ts - now.getTime()) < 24 * 3600_000 ? new Date(p.data.ts) : now;
    docs.push({ name: p.data.name, user_id: user._id, session_id: p.data.session_id ?? null, ts, local_date: localDate(ts, user.settings.timezone), props: clean(p.data.name, p.data.props) });
  }
  if (docs.length) await db.c.analytics_events.insertMany(docs as never[]);
  if (docs.length === 0 && rejected > 0 && !user.settings?.analytics_opt_out) throw new AppError("VALIDATION", "Sự kiện không hợp lệ");
  return { accepted: docs.length, rejected };
}

export const uid = (id: ObjectId | string) => (typeof id === "string" ? new ObjectId(id) : id);
